/**
 * @file Unit tests for the phase loop, night prompts, and vote mechanics
 * in engine.js. Rulebook "Round structure" and "Voting".
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GAME_ERRORS,
  NIGHT_ACTIONS,
  PHASES,
  TEAMS,
} from "../../../shared/game.js";
import {
  DAWN_SECONDS,
  DISCUSSION_SECONDS,
  NIGHT_SECONDS,
  VOTE_LOCK_SECONDS,
} from "../../src/game/constants.js";
import {
  advance,
  castVote,
  closeVote,
  createGame,
  getNightPrompt,
  nextDeadline,
  skipPhase,
  submitNightAction,
} from "../../src/game/engine.js";
import { createSeededRandom } from "../../src/game/random.js";
import { ROLES } from "../../src/game/roles.js";

const SECOND = 1000;
const START = 1_000_000;
const PLAYER_COUNT = 5;
const LATER = 10 * 60 * SECOND;

/** A fresh 5-player game at Night 1. */
function newGame(options = {}) {
  return createGame({
    id: "game-1",
    playerIds: Array.from({ length: PLAYER_COUNT }, (_, i) => `p${i + 1}`),
    roleSetup: {},
    random: createSeededRandom(1),
    now: START,
    ...options,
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

/** Runs the game forward to the start of the next Vote. */
function toVote(game) {
  let current = game;
  while (current.phase !== PHASES.VOTE) {
    current = advance(current, nextDeadline(current));
  }
  return current;
}

/** Everyone abstains. */
function everyoneAbstains(game, now) {
  let current = game;
  for (const id of current.order) {
    current = castVote(current, id, { abstain: true }, now).game;
  }
  return current;
}

/** A fake-button action. */
function fake(...targetIds) {
  return { kind: NIGHT_ACTIONS.FAKE, targetIds };
}

describe("createGame", () => {
  it("starts at Night 1 with the night timer running", () => {
    const game = newGame();
    assert.equal(game.phase, PHASES.NIGHT);
    assert.equal(game.round, 1);
    assert.equal(game.deadline, START + NIGHT_SECONDS * SECOND);
    assert.equal(game.vote, null);
    assert.equal(game.lastResult, null);
    assert.equal(game.outcome, null);
  });

  it("lists the Head and the picked roles publicly", () => {
    const game = newGame({ roleSetup: { [ROLES.DOCTOR]: 1 } });
    assert.deepEqual(game.roleList, [
      { roleId: ROLES.HEAD_ALIEN, copies: 1 },
      { roleId: ROLES.DOCTOR, copies: 1 },
    ]);
  });

  it("fixes the settings for this lobby size", () => {
    const game = newGame();
    assert.equal(game.settings.playerCount, PLAYER_COUNT);
    assert.equal(game.settings.voteThreshold, 3);
    assert.equal(game.settings.voteLockSeconds, VOTE_LOCK_SECONDS);
  });
});

describe("phase loop", () => {
  it("runs Night, Dawn, Day, then Vote on their timers", () => {
    let game = newGame();
    const nightEnd = START + NIGHT_SECONDS * SECOND;

    assert.equal(advance(game, nightEnd - 1), game, "not due yet");

    game = advance(game, nightEnd);
    assert.equal(game.phase, PHASES.DAWN);
    assert.equal(game.deadline, nightEnd + DAWN_SECONDS * SECOND);

    game = advance(game, game.deadline);
    assert.equal(game.phase, PHASES.DAY);
    assert.equal(
      game.deadline,
      nightEnd + (DAWN_SECONDS + DISCUSSION_SECONDS) * SECOND,
    );

    game = advance(game, game.deadline);
    assert.equal(game.phase, PHASES.VOTE);
    assert.equal(game.deadline, null);
  });

  it("keeps the vote open with no timer until ballots or the host", () => {
    const game = toVote(newGame());
    assert.equal(nextDeadline(game), null);
    assert.equal(advance(game, START + LATER), game);
  });

  it("runs the night in full even when everyone has acted", () => {
    let game = newGame();
    for (const id of game.order) {
      const prompt = getNightPrompt(game, id);
      game = submitNightAction(game, id, {
        kind: prompt.kind,
        targetIds: prompt.targetIds.slice(0, 1),
      }).game;
    }
    assert.equal(advance(game, START + SECOND).phase, PHASES.NIGHT);
  });

  it("catches up when several deadlines have passed", () => {
    const game = advance(newGame(), START + LATER);
    assert.equal(game.phase, PHASES.VOTE);
  });

  it("honours custom phase lengths", () => {
    const game = newGame({ phaseSeconds: { night: 2, dawn: 2, day: 2 } });
    assert.equal(game.deadline, START + 2 * SECOND);
  });

  it("never changes the game it was given", () => {
    const game = newGame();
    const snapshot = structuredClone(game);
    const [player, other] = humansOf(game);
    advance(game, START + LATER);
    submitNightAction(game, player, fake(other));
    assert.deepEqual(game, snapshot);
  });
});

describe("night actions", () => {
  it("gives idle players the fake button with every other player", () => {
    const game = newGame();
    const [player] = humansOf(game);
    const prompt = getNightPrompt(game, player);
    assert.equal(prompt.kind, NIGHT_ACTIONS.FAKE);
    assert.deepEqual(
      prompt.targetIds,
      game.order.filter((id) => id !== player),
    );
    assert.equal(prompt.maxTargets, game.settings.abductionsPerNight);
  });

  it("records an action and lets the player change it", () => {
    let game = newGame();
    const [player, first, second] = humansOf(game);
    game = submitNightAction(game, player, fake(first)).game;
    game = submitNightAction(game, player, fake(second)).game;
    assert.deepEqual(game.night.actions[player], fake(second));
  });

  it("allows skipping (no targets)", () => {
    const game = newGame();
    const [player] = humansOf(game);
    assert.deepEqual(
      submitNightAction(game, player, fake()).game.night.actions[player],
      fake(),
    );
  });

  it("rejects bad actions", () => {
    const game = newGame();
    const [player, other, third] = humansOf(game);
    const check = (action, error) =>
      assert.equal(submitNightAction(game, player, action).error, error);
    check(fake(player), GAME_ERRORS.INVALID_TARGET);
    check(fake("nobody"), GAME_ERRORS.INVALID_TARGET);
    check(fake(other, third), GAME_ERRORS.INVALID_TARGET);
    check(fake(other, other), GAME_ERRORS.INVALID_TARGET);
    check(
      { kind: NIGHT_ACTIONS.FAKE, targetIds: other },
      GAME_ERRORS.INVALID_TARGET,
    );
    check(
      { kind: NIGHT_ACTIONS.ABDUCT, targetIds: [other] },
      GAME_ERRORS.INVALID_ACTION,
    );
    assert.equal(
      submitNightAction(game, "ghost", fake(other)).error,
      GAME_ERRORS.NOT_IN_GAME,
    );
    assert.equal(
      submitNightAction(toVote(game), player, fake(other)).error,
      GAME_ERRORS.WRONG_PHASE,
    );
  });

  it("clears last night's actions when a new night starts", () => {
    let game = newGame();
    const [player, other] = humansOf(game);
    game = submitNightAction(game, player, fake(other)).game;
    game = toVote(game);
    game = closeVote(game, START + LATER).game;
    assert.equal(game.phase, PHASES.NIGHT);
    assert.deepEqual(game.night.actions, {});
  });

  it("keeps the Head out of the fake button on abduction nights", () => {
    const game = newGame();
    assert.equal(getNightPrompt(game, headOf(game)).kind, NIGHT_ACTIONS.ABDUCT);
  });
});

describe("voting mechanics", () => {
  it("accepts any name, including your own, or Abstain", () => {
    let game = toVote(newGame());
    game = castVote(game, "p1", { targetId: "p1" }, START).game;
    game = castVote(game, "p2", { abstain: true }, START).game;
    assert.deepEqual(game.vote.ballots.p1, { targetId: "p1" });
    assert.deepEqual(game.vote.ballots.p2, { abstain: true });
  });

  it("rejects ballots outside the vote or for unknown players", () => {
    const night = newGame();
    assert.equal(
      castVote(night, "p1", { abstain: true }, START).error,
      GAME_ERRORS.WRONG_PHASE,
    );
    const game = toVote(night);
    assert.equal(
      castVote(game, "p1", { targetId: "x" }, START).error,
      GAME_ERRORS.INVALID_TARGET,
    );
    assert.equal(
      castVote(game, "p1", {}, START).error,
      GAME_ERRORS.INVALID_TARGET,
    );
    assert.equal(
      castVote(game, "ghost", { abstain: true }, START).error,
      GAME_ERRORS.NOT_IN_GAME,
    );
  });

  it("starts the lock-in only when every ballot is in", () => {
    let game = toVote(newGame());
    const [last, ...rest] = game.order;
    for (const id of rest) {
      game = castVote(game, id, { abstain: true }, START).game;
    }
    assert.equal(game.vote.lockDeadline, null);
    game = castVote(game, last, { targetId: "p2" }, START).game;
    assert.equal(game.vote.lockDeadline, START + VOTE_LOCK_SECONDS * SECOND);
  });

  it("does not restart the lock-in when a vote changes", () => {
    let game = everyoneAbstains(toVote(newGame()), START);
    const lock = game.vote.lockDeadline;
    game = castVote(game, "p1", { targetId: "p3" }, START + 3 * SECOND).game;
    assert.equal(game.vote.lockDeadline, lock);
    assert.deepEqual(game.vote.ballots.p1, { targetId: "p3" });
  });

  it("closes when the lock-in ends and starts the next round", () => {
    let game = everyoneAbstains(toVote(newGame()), START);
    const lock = game.vote.lockDeadline;
    assert.equal(advance(game, lock - 1).phase, PHASES.VOTE);
    game = advance(game, lock);
    assert.equal(game.phase, PHASES.NIGHT);
    assert.equal(game.round, 2);
    assert.equal(game.deadline, lock + NIGHT_SECONDS * SECOND);
  });

  it("lets the host close early; missing ballots become Abstain", () => {
    let game = toVote(newGame());
    game = castVote(game, "p1", { targetId: "p2" }, START).game;
    game = closeVote(game, START).game;
    assert.equal(game.phase, PHASES.NIGHT);
    assert.equal(game.round, 2);
    assert.deepEqual(game.vote.ballots.p1, { targetId: "p2" });
    for (const id of ["p2", "p3", "p4", "p5"]) {
      assert.deepEqual(game.vote.ballots[id], { abstain: true });
    }
  });

  it("only closes during the vote", () => {
    assert.equal(closeVote(newGame(), START).error, GAME_ERRORS.WRONG_PHASE);
  });
});

describe("dev skip phase", () => {
  const dawn = advance(newGame(), START + NIGHT_SECONDS * SECOND);
  const day = advance(dawn, dawn.deadline);

  it("ends the Night early and resolves it, like its timer", () => {
    const night = newGame();
    const [target] = humansOf(night);
    const planned = submitNightAction(night, headOf(night), {
      kind: NIGHT_ACTIONS.ABDUCT,
      targetIds: [target],
    }).game;
    const skippedAt = START + SECOND;
    const game = skipPhase(planned, skippedAt).game;
    assert.equal(game.phase, PHASES.DAWN);
    assert.equal(game.round, 1);
    assert.equal(game.deadline, skippedAt + DAWN_SECONDS * SECOND);
    assert.equal(game.players[target].team, TEAMS.ALIENS);
    assert.equal(planned.phase, PHASES.NIGHT, "input game unchanged");
  });

  it("ends Dawn early and starts a full Day", () => {
    const skippedAt = dawn.deadline - SECOND;
    const game = skipPhase(dawn, skippedAt).game;
    assert.equal(game.phase, PHASES.DAY);
    assert.equal(game.round, dawn.round);
    assert.equal(game.deadline, skippedAt + DISCUSSION_SECONDS * SECOND);
  });

  it("ends the Day early and starts a fresh Vote, same round", () => {
    const game = skipPhase(day, day.deadline - SECOND).game;
    assert.equal(game.phase, PHASES.VOTE);
    assert.equal(game.round, day.round);
    assert.equal(game.deadline, null);
    assert.deepEqual(game.vote.ballots, {});
    assert.equal(nextDeadline(game), null, "no timer until ballots are in");
    assert.equal(day.phase, PHASES.DAY, "input game unchanged");
  });

  it("closes the Vote like the host can, missing ballots as Abstain", () => {
    const vote = toVote(newGame());
    const [voter, target] = humansOf(vote);
    const voted = castVote(
      vote,
      voter,
      { targetId: target },
      START + LATER,
    ).game;
    assert.deepEqual(
      skipPhase(voted, START + LATER).game,
      closeVote(voted, START + LATER).game,
    );
  });

  it("does nothing after Game Over", () => {
    let game = toVote(newGame());
    for (const id of game.order) {
      game = castVote(game, id, { targetId: headOf(game) }, START + LATER).game;
    }
    game = closeVote(game, START + LATER).game;
    assert.equal(game.phase, PHASES.OVER);
    assert.equal(skipPhase(game, START + LATER).error, GAME_ERRORS.WRONG_PHASE);
  });
});
