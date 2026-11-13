/**
 * @file Unit tests for removing a player who is kicked or leaves: the
 * recount, the immediate win check, and the clean-up of everything they
 * left pending. Rulebook "Lobby, disconnects, and joining" (When a player
 * is kicked or leaves) and "Teams and win conditions".
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEPARTURE_KINDS,
  GAME_ERRORS,
  NIGHT_ACTIONS,
  OUTCOME_REASONS,
  PHASES,
  TEAMS,
  VOTE_RESULTS,
} from "../../../shared/game.js";
import { VOTE_LOCK_SECONDS } from "../../src/game/constants.js";
import {
  advance,
  castVote,
  closeVote,
  createGame,
  getNightPrompt,
  nextDeadline,
  submitNightAction,
} from "../../src/game/engine.js";
import { NOTICE_KINDS } from "../../src/game/messages.js";
import { availableAlienRoles } from "../../src/game/night.js";
import { createSeededRandom } from "../../src/game/random.js";
import { removePlayer } from "../../src/game/removal.js";
import { ROLES } from "../../src/game/roles.js";
import { getPlayerView } from "../../src/game/view.js";

const START = 6_000_000;
const SECOND = 1000;
const LOCK_MS = VOTE_LOCK_SECONDS * SECOND;
const { KICKED, LEFT } = DEPARTURE_KINDS;
const ABSTAIN = Object.freeze({ abstain: true });

/** A game with players p1..pN named "Name pN". */
function newGame(count = 8, roleSetup = {}, seed = 1) {
  const playerIds = Array.from({ length: count }, (_, i) => `p${i + 1}`);
  return createGame({
    id: "g",
    playerIds,
    roleSetup,
    random: createSeededRandom(seed),
    now: START,
    names: Object.fromEntries(playerIds.map((id) => [id, `Name ${id}`])),
  });
}

/** A room for getPlayerView (names come from the game). */
function roomFor(game) {
  return {
    hostId: "p1",
    players: Object.keys(game.players).map((id) => ({
      id,
      name: "",
      connected: true,
    })),
  };
}

/** @returns {string} The Head's id. */
function headOf(game) {
  return game.order.find((id) => game.players[id].isHead);
}

/** @returns {string[]} Players on the human team, in order. */
function humansOf(game) {
  return game.order.filter((id) => game.players[id].team === TEAMS.HUMANS);
}

/** Test setup: give a player a role that can act tonight. */
function giveRole(game, playerId, roleId, team) {
  const next = structuredClone(game);
  Object.assign(next.players[playerId], {
    team,
    role: roleId,
    humanRole: team === TEAMS.HUMANS ? roleId : null,
    roleSinceRound: next.round,
  });
  return next;
}

/** Submits a night action and expects it to work. */
function act(game, playerId, kind, targetIds = [], extra = {}) {
  const result = submitNightAction(game, playerId, {
    kind,
    targetIds,
    ...extra,
  });
  assert.ok(result.game, `${kind} by ${playerId}: ${result.error}`);
  return result.game;
}

/** Removes a player and expects it to work. */
function remove(game, playerId, kind = KICKED, now = START) {
  const result = removePlayer(game, playerId, kind, now);
  assert.ok(result.game, `remove ${playerId}: ${result.error}`);
  return result.game;
}

/** Casts a ballot and expects it to work. */
function vote(game, voterId, ballot) {
  const result = castVote(game, voterId, ballot, START);
  assert.ok(result.game, `${voterId}: ${result.error}`);
  return result.game;
}

/** Runs timers until the game reaches `phase`. */
function runTo(game, phase) {
  let current = game;
  while (current.phase !== phase) {
    current = advance(current, nextDeadline(current));
  }
  return current;
}

/** From any phase, closes the next vote and lands on the next Night. */
function nextNight(game) {
  return runTo(closeVote(runTo(game, PHASES.VOTE), START).game, PHASES.NIGHT);
}

/** @returns {string[]} Notice kinds a player got this dawn. */
function noticeKinds(game, playerId) {
  return (game.dawn.notices[playerId] ?? []).map((notice) => notice.kind);
}

describe("removing a player", () => {
  it("takes them out at once and recounts the threshold and majority", () => {
    const game = newGame(8);
    const [leaverId] = humansOf(game);
    const after = remove(game, leaverId, LEFT);
    assert.equal(after.order.length, 7);
    assert.equal(after.order.includes(leaverId), false);
    assert.ok(after.players[leaverId], "record kept for references");
    assert.equal(game.settings.voteThreshold, 5);
    assert.equal(after.settings.voteThreshold, 4);
    assert.equal(after.settings.alienWinCount, 4);
    assert.deepEqual(after.departures, [
      {
        playerId: leaverId,
        kind: LEFT,
        round: 1,
        phaseSeq: game.phaseSeq,
      },
    ]);
    assert.equal(game.order.length, 8, "input game unchanged");
  });

  it("keeps the abduction pace and round limit from the start", () => {
    // 7 players abduct every night; 6 would abduct every other night.
    const game = newGame(7);
    const after = remove(game, humansOf(game)[0]);
    for (const key of [
      "abductionInterval",
      "abductionsPerNight",
      "roundLimit",
    ]) {
      assert.equal(after.settings[key], game.settings[key], key);
    }
  });

  it("keeps going with fewer than 5 players", () => {
    const game = newGame(5);
    const after = remove(game, humansOf(game)[0]);
    assert.equal(after.order.length, 4);
    assert.equal(after.phase, PHASES.NIGHT);
  });

  it("refuses at Game Over and for anyone not in the game", () => {
    const game = newGame(5);
    const [first, second] = humansOf(game);
    const after = remove(game, first);
    assert.equal(
      removePlayer(after, first, KICKED, START).error,
      GAME_ERRORS.NOT_IN_GAME,
    );
    const over = remove(game, headOf(game));
    assert.equal(
      removePlayer(over, second, KICKED, START).error,
      GAME_ERRORS.WRONG_PHASE,
    );
  });

  it("stops them acting, voting, being picked, or seeing the game", () => {
    const game = newGame(8);
    const [leaverId, otherId] = humansOf(game);
    const after = remove(game, leaverId);
    assert.equal(
      submitNightAction(after, leaverId, {
        kind: NIGHT_ACTIONS.FAKE,
        targetIds: [],
      }).error,
      GAME_ERRORS.NOT_IN_GAME,
    );
    assert.equal(
      getNightPrompt(after, otherId).targetIds.includes(leaverId),
      false,
    );
    assert.equal(getPlayerView(after, roomFor(after), leaverId, START), null);

    const atVote = runTo(after, PHASES.VOTE);
    assert.equal(
      castVote(atVote, leaverId, ABSTAIN, START).error,
      GAME_ERRORS.NOT_IN_GAME,
    );
    assert.equal(
      castVote(atVote, otherId, { targetId: leaverId }, START).error,
      GAME_ERRORS.INVALID_TARGET,
    );
  });
});

describe("their night", () => {
  it("drops their own action (a jam)", () => {
    const base = newGame(8, { [ROLES.JAMMER]: 1 });
    const [jammerId, targetId] = humansOf(base);
    let game = giveRole(base, jammerId, ROLES.JAMMER, TEAMS.ALIENS);
    game = act(game, jammerId, NIGHT_ACTIONS.JAM, [targetId]);
    const after = remove(game, jammerId);
    assert.equal(after.night.actions[jammerId], undefined);
    const dawn = advance(after, after.deadline);
    assert.equal(
      noticeKinds(dawn, targetId).includes(NOTICE_KINDS.JAMMED),
      false,
    );
  });

  it("drops their Hive Mind message; the Radio Operator hears nothing", () => {
    const base = newGame(8, {
      [ROLES.HIVE_MIND]: 1,
      [ROLES.RADIO_OPERATOR]: 1,
    });
    const [hiveId, radioId] = humansOf(base);
    let game = giveRole(base, hiveId, ROLES.HIVE_MIND, TEAMS.ALIENS);
    game = giveRole(game, radioId, ROLES.RADIO_OPERATOR, TEAMS.HUMANS);
    game = act(game, hiveId, NIGHT_ACTIONS.MESSAGE, [], { text: "hi" });
    const dawn = advance(remove(game, hiveId), game.deadline);
    assert.deepEqual(noticeKinds(dawn, radioId), [NOTICE_KINDS.RADIO_SILENT]);
    assert.equal(
      noticeKinds(dawn, headOf(game)).includes(NOTICE_KINDS.HIVE_MESSAGE),
      false,
    );
  });

  it("takes them out of the Head's picks, who can pick again", () => {
    const game = newGame(8);
    const [leaverId, otherId] = humansOf(game);
    const picked = act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [leaverId]);
    const after = remove(picked, leaverId);
    assert.deepEqual(after.night.actions[headOf(game)].targetIds, []);
    assert.deepEqual(after.night.actions[headOf(game)].roleIds, []);
    const repicked = act(after, headOf(game), NIGHT_ACTIONS.ABDUCT, [otherId]);
    const dawn = advance(repicked, repicked.deadline);
    assert.equal(dawn.players[otherId].team, TEAMS.ALIENS);
  });

  it("keeps the Head's role picks matched to the targets left", () => {
    // 16 players: the Head may abduct two a night.
    const game = newGame(16, { [ROLES.JAMMER]: 1 });
    const [first, second] = humansOf(game);
    const picked = act(
      game,
      headOf(game),
      NIGHT_ACTIONS.ABDUCT,
      [first, second],
      { roleIds: [ROLES.REGULAR_ALIEN, ROLES.JAMMER] },
    );
    const after = remove(picked, first);
    const { targetIds, roleIds } = after.night.actions[headOf(game)];
    assert.deepEqual(targetIds, [second]);
    assert.deepEqual(roleIds, [ROLES.JAMMER]);
  });

  it("leaves a Conspiracy Theorist with two picks and no result", () => {
    const base = newGame(8);
    const [checkerId, a, b, leaverId] = humansOf(base);
    let game = giveRole(
      base,
      checkerId,
      ROLES.CONSPIRACY_THEORIST,
      TEAMS.HUMANS,
    );
    game = act(game, checkerId, NIGHT_ACTIONS.CHECK, [a, leaverId, b]);
    const after = remove(game, leaverId);
    assert.deepEqual(after.night.actions[checkerId].targetIds, [a, b]);
    const dawn = advance(after, after.deadline);
    assert.equal(
      noticeKinds(dawn, checkerId).includes(NOTICE_KINDS.CHECK_RESULT),
      false,
    );
  });

  it("lets an egg they planted hatch on schedule", () => {
    const base = newGame(8, { [ROLES.INCUBATOR]: 1 });
    const [incubatorId, carrierId] = humansOf(base);
    let game = giveRole(base, incubatorId, ROLES.INCUBATOR, TEAMS.ALIENS);
    game = act(game, incubatorId, NIGHT_ACTIONS.PLANT_EGG, [carrierId]);
    let dawn = advance(game, game.deadline);
    assert.equal(dawn.players[carrierId].egg.hatchRound, 3);
    dawn = remove(dawn, incubatorId);

    const night3 = nextNight(nextNight(dawn));
    assert.equal(night3.round, 3);
    assert.equal(night3.players[carrierId].team, TEAMS.HUMANS);
    const hatched = advance(night3, night3.deadline);
    assert.equal(hatched.players[carrierId].team, TEAMS.ALIENS);
  });

  it("makes their alien role gone for the rest of the game", () => {
    const base = newGame(8, { [ROLES.JAMMER]: 1 });
    const [jammerId] = humansOf(base);
    const game = giveRole(base, jammerId, ROLES.JAMMER, TEAMS.ALIENS);
    assert.equal(availableAlienRoles(game).includes(ROLES.JAMMER), false);
    const after = remove(game, jammerId);
    assert.equal(availableAlienRoles(after).includes(ROLES.JAMMER), false);
    assert.deepEqual(after.alienRolesGone, [ROLES.JAMMER]);
  });
});

describe("their vote", () => {
  it(
    "clears their ballot and every ballot naming them; a running " +
      "lock-in keeps going",
    () => {
      const atVote = runTo(newGame(5), PHASES.VOTE);
      const [leaverId, targetId] = humansOf(atVote);
      const rest = atVote.order.filter(
        (id) => id !== leaverId && id !== targetId,
      );
      let game = vote(atVote, leaverId, { targetId });
      game = vote(game, targetId, { targetId: leaverId });
      game = rest.reduce((current, id) => vote(current, id, ABSTAIN), game);
      assert.equal(game.vote.lockDeadline, START + LOCK_MS);

      const later = START + SECOND;
      const after = remove(game, leaverId, LEFT, later);
      assert.equal(after.vote.ballots[leaverId], undefined);
      assert.equal(after.vote.ballots[targetId], undefined, "voted for them");
      assert.deepEqual(after.vote.ballots[rest[0]], ABSTAIN);
      assert.equal(after.vote.lockDeadline, START + LOCK_MS);
      assert.ok(vote(after, targetId, ABSTAIN), "can vote again");
    },
  );

  it("starts the lock-in when they were the last one missing", () => {
    const atVote = runTo(newGame(5), PHASES.VOTE);
    const [leaverId] = humansOf(atVote);
    const rest = atVote.order.filter((id) => id !== leaverId);
    const game = rest.reduce(
      (current, id) => vote(current, id, ABSTAIN),
      atVote,
    );
    assert.equal(game.vote.lockDeadline, null);
    const later = START + SECOND;
    assert.equal(
      remove(game, leaverId, KICKED, later).vote.lockDeadline,
      later + LOCK_MS,
    );
  });

  it("frees a player they hypnotized to vote", () => {
    const base = newGame(8, { [ROLES.HYPNOTIST]: 1 });
    const [hypnotistId, victimId, targetId] = humansOf(base);
    let game = giveRole(base, hypnotistId, ROLES.HYPNOTIST, TEAMS.ALIENS);
    game = act(game, hypnotistId, NIGHT_ACTIONS.HYPNOTIZE, [victimId]);
    game = runTo(advance(game, game.deadline), PHASES.VOTE);
    game = vote(game, hypnotistId, { targetId });
    assert.deepEqual(game.vote.ballots[victimId], { targetId });

    const after = remove(game, hypnotistId);
    assert.equal(after.players[victimId].hypnotizedBy, null);
    assert.equal(after.vote.ballots[victimId], undefined);
    assert.deepEqual(
      vote(after, victimId, ABSTAIN).vote.ballots[victimId],
      ABSTAIN,
    );
  });
});

describe("twins", () => {
  const base = newGame(8, { [ROLES.TWINS]: 1 });
  const [leaverId, stayerId] = base.order.filter(
    (id) => base.players[id].role === ROLES.TWINS,
  );

  it("the other twin keeps the role and sees that their twin left", () => {
    const after = remove(base, leaverId, LEFT);
    const view = getPlayerView(after, roomFor(after), stayerId, START);
    assert.equal(view.me.role.id, ROLES.TWINS);
    assert.deepEqual(view.me.twin, {
      id: leaverId,
      name: `Name ${leaverId}`,
      left: true,
    });
    const before = getPlayerView(base, roomFor(base), stayerId, START);
    assert.equal(before.me.twin.left, false);
  });

  it("sends no dawn alert, even if the other twin is converted later", () => {
    let game = remove(base, leaverId);
    game = act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [stayerId]);
    const dawn = advance(game, game.deadline);
    assert.equal(dawn.players[stayerId].team, TEAMS.ALIENS);
    assert.deepEqual(noticeKinds(dawn, leaverId), []);
  });
});

describe("the win check right away", () => {
  it("ends the game with nobody winning when the Head leaves", () => {
    const game = newGame(8);
    const headId = headOf(game);
    const over = remove(game, headId, LEFT);
    assert.equal(over.phase, PHASES.OVER);
    assert.deepEqual(over.outcome, {
      winner: null,
      reason: OUTCOME_REASONS.HEAD_LEFT,
      headId,
    });

    const viewerId = over.order[0];
    const view = getPlayerView(over, roomFor(over), viewerId, START).over;
    assert.equal(view.winner, null);
    assert.equal(view.youWin, null);
    assert.equal(view.text, `Name ${headId} was the Head Alien.`);
    assert.deepEqual(view.head, { id: headId, name: `Name ${headId}` });
    assert.deepEqual(
      view.players.map((player) => player.id),
      over.order,
    );
    for (const player of view.players) {
      assert.equal(player.role.id, over.players[player.id].role);
      assert.equal(player.team, over.players[player.id].team);
    }
  });

  it(
    "gives the aliens the win at once when a kick leaves them the " +
      "majority, even at Night",
    () => {
      // 5 players, 2 aliens: removing 2 humans leaves 2 of 3.
      const base = newGame(5);
      const [convertId, first, second] = humansOf(base);
      const game = giveRole(base, convertId, ROLES.REGULAR_ALIEN, TEAMS.ALIENS);
      const once = remove(game, first);
      assert.equal(once.phase, PHASES.NIGHT, "2 of 4 is not a majority");
      const twice = remove(once, second);
      assert.equal(twice.phase, PHASES.OVER);
      assert.equal(twice.outcome.winner, TEAMS.ALIENS);
      assert.equal(twice.outcome.reason, OUTCOME_REASONS.MAJORITY);
      assert.equal(twice.outcome.headId, headOf(game));
      const view = getPlayerView(twice, roomFor(twice), convertId, START);
      assert.equal(view.over.youWin, true);
      assert.equal(view.over.players, null, "roles stay secret");
    },
  );
});

describe("telling everyone", () => {
  it("announces a kick and a leave for the phase and the next one", () => {
    const game = newGame(8);
    const [kickedId, leaverId, viewerId] = humansOf(game);
    let current = remove(game, kickedId, KICKED);
    current = remove(current, leaverId, LEFT);
    const texts = (state) =>
      getPlayerView(state, roomFor(state), viewerId, START).announcements.map(
        (entry) => entry.text,
      );
    const expected = [
      `The host kicked Name ${kickedId} from the game.`,
      `Name ${leaverId} left the game.`,
    ];
    assert.deepEqual(texts(current), expected);
    const dawn = advance(current, current.deadline);
    assert.deepEqual(texts(dawn), expected, "still up in the next phase");
    assert.deepEqual(texts(advance(dawn, dawn.deadline)), []);
  });

  it("keeps a removed player's name in later results", () => {
    const atVote = runTo(newGame(5), PHASES.VOTE);
    const targetId = humansOf(atVote)[0];
    const game = atVote.order.reduce(
      (current, id) => vote(current, id, { targetId }),
      atVote,
    );
    const night = advance(game, game.vote.lockDeadline);
    assert.equal(night.lastResult.kind, VOTE_RESULTS.MISS);
    const after = remove(night, targetId);
    const view = getPlayerView(after, roomFor(after), after.order[0], START);
    assert.equal(
      view.lastResult.text,
      `Name ${targetId} is not the Head Alien.`,
    );
  });
});
