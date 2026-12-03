/**
 * @file Unit tests for getPlayerView: a player never sees another
 * player's role, team, night action, or ballot, except where the rulebook
 * allows it (the Head sees the aliens; twins see each other).
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEPARTURE_KINDS,
  NIGHT_ACTIONS,
  PHASES,
  TEAMS,
} from "../../../shared/game.js";
import {
  advance,
  castVote,
  createGame,
  nextDeadline,
  submitNightAction,
} from "../../src/game/engine.js";
import { createSeededRandom } from "../../src/game/random.js";
import { removePlayer } from "../../src/game/removal.js";
import { ROLES } from "../../src/game/roles.js";
import { getPreset } from "../../src/game/setup.js";
import { getPlayerView } from "../../src/game/view.js";

const START = 5_000_000;
const SECOND = 1000;
const BIG_LOBBY = 16;
const SEEDS = [1, 9, 77];
const PUBLIC_PLAYER_KEYS = [
  "cleared",
  "connected",
  "id",
  "isBot",
  "isHost",
  "name",
].sort();

/** A 16-player game using the full preset, so every human role is dealt. */
function bigGame(seed) {
  const playerIds = Array.from({ length: BIG_LOBBY }, (_, i) => `p${i + 1}`);
  const game = createGame({
    id: "g",
    playerIds,
    roleSetup: getPreset(BIG_LOBBY),
    random: createSeededRandom(seed),
    now: START,
  });
  const room = {
    hostId: "p1",
    members: playerIds.map((id) => ({
      id,
      name: `Name ${id}`,
      connected: true,
    })),
  };
  return { game, room };
}

/**
 * Lists every place in a view that carries a "role" or "team" field.
 *
 * @param {unknown} value View or part of it.
 * @param {string} path Path so far.
 * @returns {string[]} Paths like "me", "roleList.2", "headIntel.0".
 */
function secretPaths(value, path = "") {
  if (value === null || typeof value !== "object") {
    return [];
  }
  const here = "role" in value || "team" in value ? [path] : [];
  return here.concat(
    ...Object.entries(value).map(([key, child]) =>
      secretPaths(child, path ? `${path}.${key}` : key),
    ),
  );
}

/** True if `path` is inside `root` (root itself or below it). */
function isUnder(path, root) {
  return path === root || path.startsWith(`${root}.`);
}

/** Moves a game to the given phase on its own timers. */
function runTo(game, phase) {
  let current = game;
  while (current.phase !== phase) {
    current = advance(current, nextDeadline(current));
  }
  return current;
}

describe("getPlayerView", () => {
  it("shows only your own role and team", () => {
    for (const seed of SEEDS) {
      const { game, room } = bigGame(seed);
      for (const id of game.order) {
        const view = getPlayerView(game, room, id, START);
        const self = game.players[id];
        assert.equal(view.me.id, id);
        assert.equal(view.me.role.id, self.role);
        assert.equal(view.me.team, self.team);
        assert.equal(view.me.isHead, self.isHead);

        for (const path of secretPaths(view)) {
          const allowed =
            isUnder(path, "me") ||
            isUnder(path, "roleList") ||
            (self.isHead && isUnder(path, "headIntel"));
          assert.ok(allowed, `seed ${seed}, ${id} sees a secret at ${path}`);
        }
        for (const player of view.players) {
          assert.deepEqual(Object.keys(player).sort(), PUBLIC_PLAYER_KEYS);
        }
      }
    }
  });

  it("gives the alien list to the Head only", () => {
    const { game, room } = bigGame(1);
    const headId = game.order.find((id) => game.players[id].isHead);
    const convertId = game.order.find((id) => id !== headId);
    // Pretend a player was converted (Milestone 2 does this for real).
    game.players[convertId] = {
      ...game.players[convertId],
      team: TEAMS.ALIENS,
      role: ROLES.REGULAR_ALIEN,
    };

    const headView = getPlayerView(game, room, headId, START);
    assert.deepEqual(
      headView.headIntel.map((alien) => alien.id),
      [convertId],
    );
    assert.equal(headView.headIntel[0].role.id, ROLES.REGULAR_ALIEN);

    for (const id of game.order.filter((entry) => entry !== headId)) {
      const view = getPlayerView(game, room, id, START);
      assert.equal(view.headIntel, null, id);
    }
    // The convert does not learn who the Head is ("What converts know").
    const convertView = getPlayerView(game, room, convertId, START);
    assert.equal(JSON.stringify(convertView).includes('"isHead":true'), false);
  });

  it("lets twins see each other and no one else", () => {
    const { game, room } = bigGame(9);
    const twins = game.order.filter(
      (id) => game.players[id].role === ROLES.TWINS,
    );
    assert.equal(twins.length, 2);
    assert.equal(
      getPlayerView(game, room, twins[0], START).me.twin.id,
      twins[1],
    );
    assert.equal(
      getPlayerView(game, room, twins[1], START).me.twin.id,
      twins[0],
    );
    for (const id of game.order.filter((entry) => !twins.includes(entry))) {
      assert.equal(getPlayerView(game, room, id, START).me.twin, null);
    }
  });

  it("never shows other players' night actions", () => {
    let { game, room } = bigGame(1);
    const [actor, watcher] = game.order.filter(
      (id) => game.players[id].role === ROLES.CIVILIAN,
    );
    const target = game.order.find((id) => id !== actor);
    const action = { kind: NIGHT_ACTIONS.FAKE, targetIds: [target] };
    game = submitNightAction(game, actor, action).game;
    const mine = getPlayerView(game, room, actor, START);
    assert.deepEqual(mine.night.submitted, action);
    const other = getPlayerView(game, room, watcher, START);
    assert.equal(other.night.submitted, null);
    assert.equal(JSON.stringify(other).includes('"actions"'), false);
  });

  it("shows only your own ballot and a count during the vote", () => {
    let { game, room } = bigGame(1);
    game = runTo(game, PHASES.VOTE);
    game = castVote(game, "p2", { targetId: "p5" }, START).game;
    game = castVote(game, "p3", { abstain: true }, START).game;

    const view = getPlayerView(game, room, "p4", START);
    assert.equal(view.vote.myBallot, null);
    assert.equal(view.vote.ballotsIn, 2);
    assert.equal(view.vote.total, BIG_LOBBY);
    assert.equal(JSON.stringify(view).includes('"ballots"'), false);
    assert.deepEqual(getPlayerView(game, room, "p2", START).vote.myBallot, {
      targetId: "p5",
    });
  });

  it("lets only the host close the vote", () => {
    let { game, room } = bigGame(1);
    game = runTo(game, PHASES.VOTE);
    assert.equal(getPlayerView(game, room, "p1", START).vote.canClose, true);
    assert.equal(getPlayerView(game, room, "p2", START).vote.canClose, false);
  });

  it("reports time left in the phase", () => {
    const { game, room } = bigGame(1);
    const view = getPlayerView(game, room, "p1", game.deadline - SECOND);
    assert.equal(view.remainingMs, SECOND);
    assert.equal(
      getPlayerView(game, room, "p1", game.deadline + SECOND).remainingMs,
      0,
    );
  });

  it("returns null for someone outside the game", () => {
    const { game, room } = bigGame(1);
    assert.equal(getPlayerView(game, room, "stranger", START), null);
  });

  it(
    "shows no other roles after a kick; every remaining role only when " +
      "the Head left",
    () => {
      for (const seed of SEEDS) {
        const { game, room } = bigGame(seed);
        const headId = game.order.find((id) => game.players[id].isHead);
        const kickedId = game.order.find((id) => id !== headId);
        const kicked = removePlayer(
          game,
          kickedId,
          DEPARTURE_KINDS.KICKED,
          START,
        ).game;
        const over = removePlayer(
          kicked,
          headId,
          DEPARTURE_KINDS.LEFT,
          START,
        ).game;
        assert.equal(getPlayerView(kicked, room, kickedId, START), null);

        for (const state of [kicked, runTo(kicked, PHASES.VOTE), over]) {
          for (const id of state.order) {
            const view = getPlayerView(state, room, id, START);
            for (const path of secretPaths(view)) {
              const allowed =
                isUnder(path, "me") ||
                isUnder(path, "roleList") ||
                (game.players[id].isHead && isUnder(path, "headIntel")) ||
                (state === over && isUnder(path, "over.players"));
              assert.ok(
                allowed,
                `seed ${seed}, ${id} sees a secret at ${path} (${state.phase})`,
              );
            }
          }
        }
      }
    },
  );
});
