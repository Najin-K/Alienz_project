/**
 * @file Unit tests for the spectator view and the night log behind it:
 * what each action did (in "Night resolution order"), every player's dawn
 * notices, live night choices and ballots, the vote history, and that a
 * player's own view never carries any of it.
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEPARTURE_KINDS,
  NIGHT_ACTIONS as A,
  PHASES,
  TEAMS,
} from "../../../shared/game.js";
import {
  advance,
  castVote,
  closeVote,
  createGame,
  nextDeadline,
  submitNightAction,
} from "../../src/game/engine.js";
import { createSeededRandom } from "../../src/game/random.js";
import { removePlayer } from "../../src/game/removal.js";
import { ROLES } from "../../src/game/roles.js";
import { getSpectatorView } from "../../src/game/spectatorView.js";
import { getPlayerView } from "../../src/game/view.js";

const START = 5_000_000;
const PLAYER_COUNT = 8;
const SPECTATOR_ID = "watcher";

/** An 8-player game; every non-Head player starts as a Civilian. */
function newGame() {
  const game = createGame({
    id: "g",
    playerIds: Array.from({ length: PLAYER_COUNT }, (_, i) => `p${i + 1}`),
    roleSetup: {
      [ROLES.JAMMER]: 1,
      [ROLES.HYPNOTIST]: 1,
      [ROLES.HIVE_MIND]: 1,
      [ROLES.RADIO_OPERATOR]: 1,
    },
    random: createSeededRandom(9),
    now: START,
  });
  for (const id of game.order.filter((x) => !game.players[x].isHead)) {
    Object.assign(game.players[id], {
      role: ROLES.CIVILIAN,
      humanRole: ROLES.CIVILIAN,
      twinId: null,
    });
  }
  return game;
}

/** Room for the game: names are the ids in capitals; p1 hosts. */
function roomOf(game) {
  return {
    hostId: "p1",
    members: [
      ...Object.keys(game.players).map((id) => ({
        id,
        name: id.toUpperCase(),
        connected: true,
      })),
      { id: SPECTATOR_ID, name: "Watcher", connected: true, spectator: true },
    ],
  };
}

const headOf = (game) => game.order.find((id) => game.players[id].isHead);
const others = (game) => game.order.filter((id) => !game.players[id].isHead);
const name = (id) => id.toUpperCase();

/** Gives players roles directly; aliens keep a Civilian human role. */
function roles(game, assignments) {
  const next = structuredClone(game);
  for (const [id, roleId, team = TEAMS.HUMANS] of assignments) {
    Object.assign(next.players[id], {
      role: roleId,
      team,
      humanRole: team === TEAMS.HUMANS ? roleId : ROLES.CIVILIAN,
      roleSinceRound: next.round,
    });
  }
  return next;
}

/** Submits an action; fails the test if it's rejected. */
function act(game, id, kind, targetIds = [], extra = {}) {
  const result = submitNightAction(game, id, { kind, targetIds, ...extra });
  assert.ok(result.game, `${kind} by ${id}: ${result.error}`);
  return result.game;
}

/** Runs the timers until the game reaches a phase. */
function runTo(game, phase) {
  let current = game;
  while (current.phase !== phase) {
    current = advance(current, nextDeadline(current), createSeededRandom(1));
  }
  return current;
}

/** @returns {object} The spectator's view right now. */
function spectate(game) {
  return getSpectatorView(game, roomOf(game), SPECTATOR_ID, START);
}

describe("night log", () => {
  it("logs a jam that stops a heal and a hat that blocks an abduction", () => {
    let game = newGame();
    const head = headOf(game);
    const [jammer, doctor, hatter, target] = others(game);
    game = roles(game, [
      [jammer, ROLES.JAMMER, TEAMS.ALIENS],
      [doctor, ROLES.DOCTOR],
      [hatter, ROLES.TINFOIL_HATTER],
    ]);
    game = act(game, head, A.ABDUCT, [target], {
      roleIds: [ROLES.REGULAR_ALIEN],
    });
    game = act(game, hatter, A.HAT, [target]);
    game = act(game, jammer, A.JAM, [doctor]);
    game = act(game, doctor, A.HEAL, [target]);
    game = runTo(game, PHASES.DAWN);

    const [night] = spectate(game).history;
    assert.equal(night.round, 1);
    assert.deepEqual(night.log, [
      `${name(jammer)} (Jammer) jammed ${name(doctor)}. ` +
        `${name(doctor)}'s heal fails.`,
      `${name(hatter)} (Tinfoil Hatter) put a hat on ${name(target)}.`,
      `${name(head)} (Head Alien) tried to abduct ${name(target)}, but a ` +
        "tinfoil hat blocked it.",
      `${name(doctor)} (Doctor) tried to heal ${name(target)}, but was ` +
        "jammed.",
    ]);
    assert.equal(game.players[target].team, TEAMS.HUMANS);
  });

  it("logs a check, a cure, a skip, and the Hive Mind message", () => {
    let game = newGame();
    const head = headOf(game);
    const [jammer, doctor, theorist, hive, radio, civilian] = others(game);
    game = roles(game, [
      [jammer, ROLES.JAMMER, TEAMS.ALIENS],
      [hive, ROLES.HIVE_MIND, TEAMS.ALIENS],
      [doctor, ROLES.DOCTOR],
      [theorist, ROLES.CONSPIRACY_THEORIST],
      [radio, ROLES.RADIO_OPERATOR],
    ]);
    game = act(game, head, A.ABDUCT, [], { roleIds: [] });
    game = act(game, jammer, A.JAM, [civilian]);
    game = act(game, theorist, A.CHECK, [head, jammer, civilian]);
    game = act(game, doctor, A.HEAL, [jammer]);
    game = act(game, hive, A.MESSAGE, [], { text: "vote for P8" });
    game = runTo(game, PHASES.DAWN);

    const [night] = spectate(game).history;
    assert.deepEqual(night.log, [
      `${name(jammer)} (Jammer) jammed ${name(civilian)}.`,
      `${name(head)} (Head Alien) chose to do nothing.`,
      `${name(theorist)} (Conspiracy Theorist) checked ${name(head)}, ` +
        `${name(jammer)}, and ${name(civilian)}: 2 aliens.`,
      `${name(doctor)} (Doctor) healed ${name(jammer)}: cured, back on the ` +
        "human team as a Civilian.",
      `${name(hive)} (Hive Mind) sent the aliens a message: "vote for P8"`,
    ]);
    // Every player's private news, by player.
    const newsOf = (id) => night.notices.find((n) => n.id === id)?.texts;
    assert.deepEqual(newsOf(civilian), ["You were jammed tonight."]);
    assert.match(newsOf(theorist)[0], /2 are aliens/);
    assert.match(newsOf(jammer)[0], /You were cured/);
    assert.match(newsOf(radio)[0], /Radio static/);
    assert.match(newsOf(head)[0], /vote for P8/);
  });

  it("logs the Hunter's trap and names the Head at the end", () => {
    let game = newGame();
    const head = headOf(game);
    const [hunter] = others(game);
    game = roles(game, [[hunter, ROLES.HUNTER]]);
    game = act(game, hunter, A.SET_TRAP, [], { set: true });
    game = act(game, head, A.ABDUCT, [hunter], {
      roleIds: [ROLES.REGULAR_ALIEN],
    });
    game = runTo(game, PHASES.OVER);

    const view = spectate(game);
    assert.deepEqual(view.history[0].log, [
      `${name(hunter)} (Hunter) set the trap.`,
      `${name(head)} (Head Alien) abducted ${name(hunter)}, the Hunter, ` +
        "and the trap fired. Humans win.",
    ]);
    assert.equal(view.over.head.id, head);
    assert.match(view.over.text, /Hunter's trap/);
  });

  it("logs an egg being planted and hatching", () => {
    let game = newGame();
    const head = headOf(game);
    const [incubator, carrier] = others(game);
    game = roles(game, [[incubator, ROLES.INCUBATOR, TEAMS.ALIENS]]);
    game = act(game, head, A.ABDUCT, [], { roleIds: [] });
    game = act(game, incubator, A.PLANT_EGG, [carrier]);
    game = runTo(game, PHASES.VOTE);
    game = closeVote(game, START).game;
    game = runTo(game, PHASES.VOTE);
    game = closeVote(game, START).game;
    game = runTo(game, PHASES.DAWN);

    const [night3, , night1] = spectate(game).history;
    assert.ok(
      night1.log.includes(
        `${name(incubator)} (Incubator) planted an egg in ` +
          `${name(carrier)}. It hatches at the end of Night 3.`,
      ),
    );
    assert.ok(
      night3.log.includes(
        `The egg in ${name(carrier)} hatched. ${name(carrier)} is now a ` +
          "Regular Alien.",
      ),
    );
  });
});

describe("spectator view", () => {
  it("shows every role and team, including players who left", () => {
    let game = newGame();
    const head = headOf(game);
    const [leaver] = others(game);
    game = removePlayer(game, leaver, DEPARTURE_KINDS.LEFT, START).game;

    const view = spectate(game);
    assert.equal(view.spectator, true);
    assert.equal(view.me.id, SPECTATOR_ID);
    // Lobby order for players still in, then players who left.
    assert.deepEqual(
      view.players.map((p) => p.id),
      [...game.order, leaver],
    );
    const headRow = view.players.find((p) => p.id === head);
    assert.equal(headRow.isHead, true);
    assert.equal(headRow.role.id, ROLES.HEAD_ALIEN);
    assert.equal(headRow.team, TEAMS.ALIENS);
    const leaverRow = view.players.find((p) => p.id === leaver);
    assert.equal(leaverRow.inGame, false);
    assert.equal(leaverRow.departed, DEPARTURE_KINDS.LEFT);
  });

  it("shows night choices as they are made", () => {
    let game = newGame();
    const head = headOf(game);
    const [doctor, target, civilian] = others(game);
    game = roles(game, [[doctor, ROLES.DOCTOR]]);
    game = act(game, doctor, A.HEAL, [target]);
    game = act(game, head, A.ABDUCT, [target], {
      roleIds: [ROLES.REGULAR_ALIEN],
    });

    const plans = spectate(game).night.plans;
    const planOf = (id) => plans.find((plan) => plan.id === id);
    assert.equal(planOf(doctor).text, `Healing ${name(target)}.`);
    assert.equal(planOf(doctor).idle, false);
    assert.equal(
      planOf(head).text,
      `Abducting ${name(target)} as Regular Alien.`,
    );
    assert.equal(planOf(civilian).idle, true);
    assert.equal(planOf(civilian).chosen, false);
  });

  it("shows live ballots and keeps them in the history", () => {
    let game = newGame();
    const head = headOf(game);
    const [hypnotist, victim, voter] = others(game);
    game = roles(game, [[hypnotist, ROLES.HYPNOTIST, TEAMS.ALIENS]]);
    game = act(game, hypnotist, A.HYPNOTIZE, [victim]);
    game = runTo(game, PHASES.VOTE);
    game = castVote(game, hypnotist, { targetId: voter }, START).game;
    game = castVote(game, voter, { abstain: true }, START).game;

    const vote = spectate(game).vote;
    const ballotOf = (ballots, id) => ballots.find((b) => b.id === id);
    assert.equal(ballotOf(vote.ballots, voter).text, "Abstain");
    assert.equal(ballotOf(vote.ballots, victim).text, name(voter));
    assert.equal(ballotOf(vote.ballots, victim).hypnotized, true);
    assert.equal(ballotOf(vote.ballots, head).text, "No ballot yet");
    assert.deepEqual(vote.tally, [{ id: voter, name: name(voter), count: 2 }]);

    game = closeVote(game, START).game;
    const [round] = spectate(game).history;
    assert.match(round.vote.text, /Nobody reached the threshold/);
    assert.equal(ballotOf(round.vote.ballots, head).text, "Abstain");
    assert.equal(ballotOf(round.vote.ballots, victim).hypnotized, true);
    assert.deepEqual(
      round.vote.ballots.map((b) => b.id),
      game.order,
    );
  });

  it("never reaches a player's own view", () => {
    let game = newGame();
    game = runTo(game, PHASES.DAWN);
    for (const id of game.order) {
      const view = getPlayerView(game, roomOf(game), id, START);
      assert.equal(view.spectator, undefined);
      assert.equal(view.history, undefined);
      assert.equal(JSON.stringify(view).includes("chose to do nothing"), false);
    }
  });

  it("gives a watching host the host's controls, and nobody else", () => {
    const game = runTo(newGame(), PHASES.VOTE);
    const hostRoom = { ...roomOf(game), hostId: SPECTATOR_ID };
    const hostView = getSpectatorView(game, hostRoom, SPECTATOR_ID, START);
    assert.equal(hostView.me.isHost, true);
    assert.equal(hostView.vote.canClose, true);

    // roomOf: p1 hosts, so this spectator is not the host.
    const otherView = spectate(game);
    assert.equal(otherView.me.isHost, false);
    assert.equal(otherView.vote.canClose, false);
  });
});
