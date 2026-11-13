/**
 * @file Unit tests for Milestone 2 rules: the Head's abduction, vote
 * results (threshold edge cases and ties), and every win check. Rulebook
 * "Head Alien", "Conversion, curing, and role changes", "Voting", and
 * "Teams and win conditions".
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NIGHT_ACTIONS,
  OUTCOME_REASONS,
  PHASES,
  TEAMS,
  VOTE_RESULTS,
} from "../../../shared/game.js";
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
import { isAbductionNight } from "../../src/game/night.js";
import { createSeededRandom } from "../../src/game/random.js";
import { ROLES } from "../../src/game/roles.js";
import { getPlayerView } from "../../src/game/view.js";
import { countAliens } from "../../src/game/win.js";

const START = 2_000_000;

/** A new game with `count` players p1..pN. */
function newGame(count, seed = 1) {
  return createGame({
    id: "g",
    playerIds: Array.from({ length: count }, (_, i) => `p${i + 1}`),
    roleSetup: {},
    random: createSeededRandom(seed),
    now: START,
  });
}

/** A room for getPlayerView with names "Name pN". */
function roomFor(game) {
  return {
    hostId: game.order[0],
    players: game.order.map((id) => ({
      id,
      name: `Name ${id}`,
      connected: true,
    })),
  };
}

/** @returns {string} The Head's id. */
function headOf(game) {
  return game.order.find((id) => game.players[id].isHead);
}

/** @returns {string[]} Everyone on the human team. */
function humansOf(game) {
  return game.order.filter((id) => game.players[id].team === TEAMS.HUMANS);
}

/** Runs timers until the game reaches `phase`. */
function runTo(game, phase) {
  let current = game;
  while (current.phase !== phase) {
    current = advance(current, nextDeadline(current));
  }
  return current;
}

/** The Head abducts `targetIds` tonight. */
function abduct(game, targetIds) {
  const result = submitNightAction(game, headOf(game), {
    kind: NIGHT_ACTIONS.ABDUCT,
    targetIds,
  });
  assert.ok(result.game, `abduct failed: ${result.error}`);
  return result.game;
}

/** Turns players into Regular Aliens directly (test setup only). */
function convert(game, ids) {
  const next = structuredClone(game);
  for (const id of ids) {
    next.players[id].team = TEAMS.ALIENS;
    next.players[id].role = ROLES.REGULAR_ALIEN;
  }
  return next;
}

/**
 * From Vote: `votes` players vote for `targetId`, the rest abstain, and the
 * vote closes after its lock-in.
 */
function voteAndClose(game, targetId, votes) {
  let current = game;
  current.order.forEach((id, index) => {
    const ballot = index < votes ? { targetId } : { abstain: true };
    current = castVote(current, id, ballot, START).game;
  });
  return advance(current, current.vote.lockDeadline);
}

describe("abduction nights", () => {
  it("runs every other night from Night 1 at 5 to 6 players", () => {
    for (const size of [5, 6]) {
      const game = newGame(size);
      const nights = [1, 2, 3, 4, 5].map((round) =>
        isAbductionNight({ ...game, round }),
      );
      assert.deepEqual(nights, [true, false, true, false, true], `${size}`);
    }
  });

  it("runs every night at 7 or more players", () => {
    for (const size of [7, 12, 16, 20]) {
      const game = newGame(size);
      for (const round of [1, 2, 3]) {
        assert.equal(isAbductionNight({ ...game, round }), true);
      }
    }
  });

  it("gives the Head the fake button on other nights", () => {
    let game = newGame(5);
    game = runTo(closeVote(runTo(game, PHASES.VOTE), START).game, PHASES.NIGHT);
    assert.equal(game.round, 2);
    assert.equal(getNightPrompt(game, headOf(game)).kind, NIGHT_ACTIONS.FAKE);
  });
});

describe("abduction targets", () => {
  it("lets the Head pick humans only, one at a time below 16", () => {
    const game = convert(newGame(8), []);
    const head = headOf(game);
    const prompt = getNightPrompt(game, head);
    assert.equal(prompt.kind, NIGHT_ACTIONS.ABDUCT);
    assert.equal(prompt.maxTargets, 1);
    assert.deepEqual(prompt.targetIds, humansOf(game));
  });

  it("allows two targets at 16 or more players", () => {
    const game = newGame(16);
    const [a, b, c] = humansOf(game);
    assert.equal(getNightPrompt(game, headOf(game)).maxTargets, 2);
    assert.ok(abduct(game, [a, b]));
    assert.equal(
      submitNightAction(game, headOf(game), {
        kind: NIGHT_ACTIONS.ABDUCT,
        targetIds: [a, b, c],
      }).error,
      "INVALID_TARGET",
    );
  });

  it("never offers aliens or the Head as targets", () => {
    let game = newGame(8);
    const [convertId] = humansOf(game);
    game = convert(game, [convertId]);
    const head = headOf(game);
    const prompt = getNightPrompt(game, head);
    assert.equal(prompt.targetIds.includes(convertId), false);
    assert.equal(prompt.targetIds.includes(head), false);
    assert.equal(
      submitNightAction(game, head, {
        kind: NIGHT_ACTIONS.ABDUCT,
        targetIds: [convertId],
      }).error,
      "INVALID_TARGET",
    );
  });

  it("lets the Head skip", () => {
    let game = abduct(newGame(8), []);
    const before = countAliens(game);
    game = runTo(game, PHASES.DAWN);
    assert.equal(countAliens(game), before);
  });
});

describe("night resolution", () => {
  it("turns each target into a Regular Alien and tells only them", () => {
    let game = newGame(16);
    const [a, b] = humansOf(game);
    game = runTo(abduct(game, [a, b]), PHASES.DAWN);
    for (const id of [a, b]) {
      assert.equal(game.players[id].team, TEAMS.ALIENS);
      assert.equal(game.players[id].role, ROLES.REGULAR_ALIEN);
      assert.equal(game.players[id].roleSinceRound, 2);
      assert.deepEqual(
        game.dawn.notices[id].map((n) => n.kind),
        [NOTICE_KINDS.ABDUCTED],
      );
    }
    for (const id of game.order.filter((x) => x !== a && x !== b)) {
      assert.equal(game.dawn.notices[id], undefined, id);
    }
  });

  it("updates the Head's alien list, not the convert's", () => {
    let game = newGame(8);
    const [target] = humansOf(game);
    game = runTo(abduct(game, [target]), PHASES.DAWN);
    const room = roomFor(game);

    const headView = getPlayerView(game, room, headOf(game), START);
    assert.deepEqual(
      headView.headIntel.map((alien) => alien.id),
      [target],
    );

    const convertView = getPlayerView(game, room, target, START);
    assert.equal(convertView.me.team, TEAMS.ALIENS);
    assert.equal(convertView.me.role.id, ROLES.REGULAR_ALIEN);
    assert.equal(convertView.headIntel, null);
    assert.equal(convertView.dawn.notices.length, 1);
  });

  it("keeps the abducted player playing (no elimination)", () => {
    let game = newGame(8);
    const [target] = humansOf(game);
    game = runTo(abduct(game, [target]), PHASES.VOTE);
    assert.ok(game.order.includes(target));
    assert.ok(castVote(game, target, { abstain: true }, START).game);
  });
});

describe("vote results", () => {
  it("needs more than half of all players on one name (5 players)", () => {
    const game = runTo(newGame(5), PHASES.VOTE);
    const [target] = humansOf(game);
    assert.equal(
      voteAndClose(game, target, 2).lastResult.kind,
      VOTE_RESULTS.NO_MAJORITY,
    );
    assert.equal(
      voteAndClose(game, target, 3).lastResult.kind,
      VOTE_RESULTS.MISS,
    );
  });

  it("needs 6 of 10, so an even split never passes", () => {
    const game = runTo(newGame(10), PHASES.VOTE);
    const [target] = humansOf(game);
    assert.equal(
      voteAndClose(game, target, 5).lastResult.kind,
      VOTE_RESULTS.NO_MAJORITY,
    );
    assert.equal(
      voteAndClose(game, target, 6).lastResult.kind,
      VOTE_RESULTS.MISS,
    );
  });

  it("counts abstentions toward all players but for nobody", () => {
    const game = runTo(newGame(5), PHASES.VOTE);
    const [target] = humansOf(game);
    // 2 for the target, 3 abstain: 2 is not more than half of 5.
    const result = voteAndClose(game, target, 2).lastResult;
    assert.equal(result.kind, VOTE_RESULTS.NO_MAJORITY);
    assert.equal(result.targetId, null);
  });

  it("treats a split vote as no majority", () => {
    let game = runTo(newGame(5), PHASES.VOTE);
    const [a, b] = humansOf(game);
    const ballots = [a, a, b, b, null];
    game.order.forEach((id, index) => {
      const ballot = ballots[index]
        ? { targetId: ballots[index] }
        : { abstain: true };
      game = castVote(game, id, ballot, START).game;
    });
    game = advance(game, game.vote.lockDeadline);
    assert.equal(game.lastResult.kind, VOTE_RESULTS.NO_MAJORITY);
  });

  it("counts votes for yourself", () => {
    let game = runTo(newGame(5), PHASES.VOTE);
    const [target, ...others] = humansOf(game);
    // The target votes for themselves; two others join: exactly 3 of 5.
    const forTarget = new Set([target, others[0], others[1]]);
    for (const id of game.order) {
      const ballot = forTarget.has(id)
        ? { targetId: target }
        : { abstain: true };
      game = castVote(game, id, ballot, START).game;
    }
    game = advance(game, game.vote.lockDeadline);
    assert.deepEqual(game.lastResult, {
      kind: VOTE_RESULTS.MISS,
      targetId: target,
      round: 1,
    });
  });

  it("clears a missed player, who keeps playing", () => {
    let game = runTo(newGame(5), PHASES.VOTE);
    const [target] = humansOf(game);
    game = voteAndClose(game, target, 3);
    assert.equal(game.lastResult.kind, VOTE_RESULTS.MISS);
    assert.equal(game.players[target].cleared, true);
    assert.equal(game.players[target].team, TEAMS.HUMANS);
    assert.equal(game.phase, PHASES.NIGHT);
    assert.equal(game.round, 2);
    const view = getPlayerView(game, roomFor(game), game.order[0], START);
    assert.equal(view.lastResult.text, `Name ${target} is not the Head Alien.`);
    assert.equal(view.players.find((p) => p.id === target).cleared, true);
  });

  it("announces when nobody reaches the threshold", () => {
    const game = closeVote(runTo(newGame(5), PHASES.VOTE), START).game;
    const view = getPlayerView(game, roomFor(game), game.order[0], START);
    assert.equal(
      view.lastResult.text,
      "Nobody reached the threshold. Nothing happens.",
    );
  });
});

describe("win checks", () => {
  it("humans win when a vote catches the Head", () => {
    let game = runTo(newGame(5), PHASES.VOTE);
    const head = headOf(game);
    game = voteAndClose(game, head, 3);
    assert.equal(game.phase, PHASES.OVER);
    assert.deepEqual(game.outcome, {
      winner: TEAMS.HUMANS,
      reason: OUTCOME_REASONS.VOTE,
      headId: head,
    });
    assert.equal(game.lastResult.kind, VOTE_RESULTS.CAUGHT);
  });

  it("a catch beats an alien majority in the same round", () => {
    let game = newGame(5);
    game = convert(game, humansOf(game).slice(0, 2));
    assert.equal(countAliens(game), game.settings.alienWinCount);
    game = voteAndClose(runTo(game, PHASES.VOTE), headOf(game), 3);
    assert.equal(game.outcome.winner, TEAMS.HUMANS);
  });

  it("aliens win with a majority after a vote that misses", () => {
    let game = newGame(5);
    game = convert(game, humansOf(game).slice(0, 2));
    const [human] = humansOf(game);
    game = voteAndClose(runTo(game, PHASES.VOTE), human, 3);
    assert.equal(game.lastResult.kind, VOTE_RESULTS.MISS);
    assert.deepEqual(
      [game.phase, game.outcome.winner, game.outcome.reason],
      [PHASES.OVER, TEAMS.ALIENS, OUTCOME_REASONS.MAJORITY],
    );
  });

  it("a majority reached at night waits for that day's vote", () => {
    let game = newGame(5);
    game = convert(game, humansOf(game).slice(0, 1));
    const [last] = humansOf(game);
    game = runTo(abduct(game, [last]), PHASES.DAWN);
    assert.equal(countAliens(game), game.settings.alienWinCount);
    assert.equal(game.phase, PHASES.DAWN);
    game = runTo(game, PHASES.VOTE);
    assert.equal(game.outcome, null);
    game = closeVote(game, START).game;
    assert.equal(game.outcome.reason, OUTCOME_REASONS.MAJORITY);
  });

  it("aliens win when the round limit ends with the Head free", () => {
    let game = runTo(newGame(5), PHASES.VOTE);
    game = { ...game, round: game.settings.roundLimit };
    game = closeVote(game, START).game;
    assert.deepEqual(
      [game.phase, game.outcome.winner, game.outcome.reason],
      [PHASES.OVER, TEAMS.ALIENS, OUTCOME_REASONS.ROUND_LIMIT],
    );
  });

  it("the game goes on before the round limit", () => {
    let game = runTo(newGame(5), PHASES.VOTE);
    game = { ...game, round: game.settings.roundLimit - 1 };
    game = closeVote(game, START).game;
    assert.equal(game.phase, PHASES.NIGHT);
    assert.equal(game.outcome, null);
  });

  it("catching the Head in the last round still wins for humans", () => {
    let game = runTo(newGame(5), PHASES.VOTE);
    game = { ...game, round: game.settings.roundLimit };
    game = voteAndClose(game, headOf(game), 3);
    assert.equal(game.outcome.winner, TEAMS.HUMANS);
  });

  it("stops everything once the game is over", () => {
    let game = runTo(newGame(5), PHASES.VOTE);
    game = voteAndClose(game, headOf(game), 3);
    assert.equal(nextDeadline(game), null);
    assert.equal(advance(game, START * 10), game);
    assert.equal(
      castVote(game, game.order[0], { abstain: true }, START).error,
      "WRONG_PHASE",
    );
  });
});

describe("game over view", () => {
  it("names the Head when caught; youWin follows your team", () => {
    let game = runTo(newGame(5), PHASES.VOTE);
    const head = headOf(game);
    game = voteAndClose(game, head, 3);
    const room = roomFor(game);
    for (const id of game.order) {
      const { over } = getPlayerView(game, room, id, START);
      assert.equal(over.winner, TEAMS.HUMANS);
      assert.deepEqual(over.head, { id: head, name: `Name ${head}` });
      assert.equal(over.youWin, id !== head);
      assert.equal(over.text, `Name ${head} is the Head Alien. Humans win.`);
    }
  });

  it("keeps the Head secret when aliens win", () => {
    let game = newGame(5);
    game = convert(game, humansOf(game).slice(0, 2));
    game = closeVote(runTo(game, PHASES.VOTE), START).game;
    const head = headOf(game);
    const room = roomFor(game);
    for (const id of game.order) {
      const view = getPlayerView(game, room, id, START);
      assert.equal(view.over.head, null);
      assert.equal(view.over.text.includes(`Name ${head}`), false);
      assert.equal(view.over.youWin, game.players[id].team === TEAMS.ALIENS);
    }
  });
});
