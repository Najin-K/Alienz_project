/**
 * @file Unit tests for disconnects: the game never pauses, a disconnected
 * player still counts, and the vote's lock-in doesn't wait for them.
 * Rulebook "Lobby, disconnects, and joining" and "Voting".
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NIGHT_ACTIONS,
  PHASES,
  TEAMS,
  VOTE_RESULTS,
} from "../../../shared/game.js";
import { VOTE_LOCK_SECONDS } from "../../src/game/constants.js";
import {
  advance,
  castVote,
  createGame,
  nextDeadline,
  setOffline,
  submitNightAction,
} from "../../src/game/engine.js";
import { createSeededRandom } from "../../src/game/random.js";

const START = 4_000_000;
const SECOND = 1000;
const LOCK_MS = VOTE_LOCK_SECONDS * SECOND;
const PLAYER_COUNT = 5;
const PLAYER_IDS = Array.from({ length: PLAYER_COUNT }, (_, i) => `p${i + 1}`);
const NAMES = Object.fromEntries(PLAYER_IDS.map((id) => [id, `Name ${id}`]));
const ABSTAIN = Object.freeze({ abstain: true });

/** A fresh 5-player game at Night 1. */
function newGame() {
  return createGame({
    id: "g",
    playerIds: PLAYER_IDS,
    roleSetup: {},
    random: createSeededRandom(1),
    now: START,
    names: NAMES,
  });
}

/** @returns {string} The Head's id. */
function headOf(game) {
  return game.order.find((id) => game.players[id].isHead);
}

/** @returns {string[]} Everyone but the Head. */
function humansOf(game) {
  return game.order.filter((id) => !game.players[id].isHead);
}

/** Runs timers until the game reaches `phase`. */
function runTo(game, phase) {
  let current = game;
  while (current.phase !== phase) {
    current = advance(current, nextDeadline(current));
  }
  return current;
}

/** Casts a ballot and expects it to work. */
function vote(game, voterId, ballot, now = START) {
  const result = castVote(game, voterId, ballot, now);
  assert.ok(result.game, `${voterId}: ${result.error}`);
  return result.game;
}

/** Everyone in `ids` abstains. */
function abstainAll(game, ids) {
  return ids.reduce((current, id) => vote(current, id, ABSTAIN), game);
}

describe("disconnects", () => {
  it("keeps the names from the start", () => {
    assert.deepEqual(newGame().names, NAMES);
  });

  it("never pauses: phases advance on time with someone offline", () => {
    const game = setOffline(newGame(), ["p2"], START);
    assert.equal(game.deadline, newGame().deadline);
    assert.equal(advance(game, game.deadline).phase, PHASES.DAWN);
  });

  it("still counts a disconnected player as a player", () => {
    const atVote = runTo(newGame(), PHASES.VOTE);
    const offline = setOffline(atVote, ["p2"], START);
    assert.deepEqual(offline.order, atVote.order);
    assert.equal(offline.settings.voteThreshold, atVote.settings.voteThreshold);
    assert.equal(offline.settings.alienWinCount, atVote.settings.alienWinCount);
  });

  it("resolves a night action chosen before dropping", () => {
    const night = newGame();
    const [target] = humansOf(night);
    const chosen = submitNightAction(night, headOf(night), {
      kind: NIGHT_ACTIONS.ABDUCT,
      targetIds: [target],
    }).game;
    const dawn = advance(
      setOffline(chosen, [headOf(night)], START),
      chosen.deadline,
    );
    assert.equal(dawn.players[target].team, TEAMS.ALIENS);
  });

  it("returns the same game when nothing changed, and ignores Game Over", () => {
    const game = setOffline(newGame(), ["p2"], START);
    assert.equal(setOffline(game, ["p2"], START), game);
    const over = { ...game, phase: PHASES.OVER };
    assert.equal(setOffline(over, [], START), over);
  });
});

describe("vote lock-in with someone offline", () => {
  const atVote = runTo(newGame(), PHASES.VOTE);
  const [offlineId, ...online] = atVote.order;

  it("waits for a connected player who hasn't voted", () => {
    assert.equal(abstainAll(atVote, online).vote.lockDeadline, null);
  });

  it("starts once every connected player has voted", () => {
    const game = abstainAll(setOffline(atVote, [offlineId], START), online);
    assert.equal(game.vote.lockDeadline, START + LOCK_MS);
  });

  it("starts when the last player who hasn't voted disconnects", () => {
    const later = START + SECOND;
    const game = setOffline(abstainAll(atVote, online), [offlineId], later);
    assert.equal(game.vote.lockDeadline, later + LOCK_MS);
  });

  it(
    "lets a player who returns during the lock-in vote, without a " + "restart",
    () => {
      const locked = abstainAll(setOffline(atVote, [offlineId], START), online);
      const back = setOffline(locked, [], START + SECOND);
      assert.equal(back.vote.lockDeadline, locked.vote.lockDeadline);
      const voted = vote(
        back,
        offlineId,
        { targetId: online[0] },
        START + 2 * SECOND,
      );
      assert.deepEqual(voted.vote.ballots[offlineId], { targetId: online[0] });
      assert.equal(voted.vote.lockDeadline, locked.vote.lockDeadline);
    },
  );

  it("never starts while nobody is connected", () => {
    const game = setOffline(atVote, atVote.order, START);
    assert.equal(game.vote.lockDeadline, null);
  });

  it("counts a missing ballot for no one", () => {
    // 5 players need 3 votes. Two land on the target and the offline
    // player never votes, so nobody reaches the threshold.
    const [target] = humansOf(atVote).filter((id) => id !== offlineId);
    let game = setOffline(atVote, [offlineId], START);
    online.forEach((id, index) => {
      game = vote(game, id, index < 2 ? { targetId: target } : ABSTAIN);
    });
    const closed = advance(game, game.vote.lockDeadline);
    assert.equal(closed.lastResult.kind, VOTE_RESULTS.NO_MAJORITY);
    assert.deepEqual(closed.vote.ballots[offlineId], ABSTAIN);
  });

  describe("a hypnotized player", () => {
    const [victimId, hypnotistId, ...rest] = atVote.order;
    const hypnotized = structuredClone(atVote);
    hypnotized.players[victimId].hypnotizedBy = hypnotistId;

    it("waits for a connected Hypnotist, then copies their ballot", () => {
      const waiting = abstainAll(hypnotized, rest);
      assert.equal(waiting.vote.lockDeadline, null);
      const game = vote(waiting, hypnotistId, { targetId: rest[0] });
      assert.deepEqual(game.vote.ballots[victimId], { targetId: rest[0] });
      assert.equal(game.vote.lockDeadline, START + LOCK_MS);
    });

    it("doesn't hold up the lock-in when the Hypnotist is offline", () => {
      const game = abstainAll(
        setOffline(hypnotized, [hypnotistId], START),
        rest,
      );
      assert.equal(game.vote.lockDeadline, START + LOCK_MS);
    });
  });
});
