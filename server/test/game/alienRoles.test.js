/**
 * @file Unit tests for Milestone 3: the Head handing out alien roles, and
 * the Jammer, Hypnotist, Incubator, and Hive Mind, including their
 * once-per-game limits, "nothing happens" cases, and interactions.
 * Rulebook "Head Alien", "Alien roles", "Conversion, curing, and role
 * changes", and "Night resolution order".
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
  VOTE_RESULTS,
} from "../../../shared/game.js";
import {
  HIVE_MIND_CHAR_LIMIT,
  INCUBATION_NIGHTS,
} from "../../src/game/constants.js";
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
import { createSeededRandom } from "../../src/game/random.js";
import { ROLES } from "../../src/game/roles.js";
import { getPlayerView } from "../../src/game/view.js";
import { countAliens } from "../../src/game/win.js";

const START = 3_000_000;
const ALL_ALIEN_ROLES = {
  [ROLES.JAMMER]: 1,
  [ROLES.HYPNOTIST]: 1,
  [ROLES.INCUBATOR]: 1,
  [ROLES.HIVE_MIND]: 1,
  [ROLES.RADIO_OPERATOR]: 1,
};

/** A game with every alien role enabled. Every night is an abduction night
 * from 7 players up. */
function newGame(count = 8, seed = 1) {
  return createGame({
    id: "g",
    playerIds: Array.from({ length: count }, (_, i) => `p${i + 1}`),
    roleSetup: ALL_ALIEN_ROLES,
    random: createSeededRandom(seed),
    now: START,
  });
}

/** @returns {string} The Head's id. */
function headOf(game) {
  return game.order.find((id) => game.players[id].isHead);
}

/** @returns {string[]} Humans, in lobby order. */
function humansOf(game) {
  return game.order.filter((id) => game.players[id].team === TEAMS.HUMANS);
}

/** Test setup: make a player an alien with a role who can act tonight. */
function giveRole(game, playerId, roleId) {
  const next = structuredClone(game);
  Object.assign(next.players[playerId], {
    team: TEAMS.ALIENS,
    role: roleId,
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

/** Runs timers until the game reaches `phase`. */
function runTo(game, phase) {
  let current = game;
  while (current.phase !== phase) {
    current = advance(current, nextDeadline(current));
  }
  return current;
}

/** From Dawn or Day, closes the vote and lands on the next Night. */
function nextNight(game) {
  return runTo(closeVote(runTo(game, PHASES.VOTE), START).game, PHASES.NIGHT);
}

/** @returns {string[]} Notice kinds a player got this dawn. */
function noticeKinds(game, playerId) {
  return (game.dawn.notices[playerId] ?? []).map((notice) => notice.kind);
}

/** A room for getPlayerView. */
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

describe("the Head hands out alien roles", () => {
  it("offers Regular Alien plus every enabled role nobody holds", () => {
    const game = newGame();
    assert.deepEqual(getNightPrompt(game, headOf(game)).roleOptions, [
      ROLES.REGULAR_ALIEN,
      ROLES.JAMMER,
      ROLES.HYPNOTIST,
      ROLES.INCUBATOR,
      ROLES.HIVE_MIND,
    ]);
  });

  it("gives the chosen role and tells the new alien", () => {
    let game = newGame();
    const [target] = humansOf(game);
    game = act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [target], {
      roleIds: [ROLES.JAMMER],
    });
    game = runTo(game, PHASES.DAWN);
    assert.equal(game.players[target].role, ROLES.JAMMER);
    assert.match(game.dawn.notices[target][0].text, /as a Jammer/);
    const headView = getPlayerView(game, roomFor(game), headOf(game), START);
    assert.equal(headView.headIntel[0].role.id, ROLES.JAMMER);
  });

  it("defaults to Regular Alien", () => {
    let game = newGame();
    const [target] = humansOf(game);
    game = runTo(
      act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [target]),
      PHASES.DAWN,
    );
    assert.equal(game.players[target].role, ROLES.REGULAR_ALIEN);
  });

  it("stops offering a role once someone holds it", () => {
    let game = newGame();
    const [target] = humansOf(game);
    game = act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [target], {
      roleIds: [ROLES.JAMMER],
    });
    game = nextNight(game);
    assert.equal(
      getNightPrompt(game, headOf(game)).roleOptions.includes(ROLES.JAMMER),
      false,
    );
  });

  it("rejects roles that are not enabled or not available", () => {
    const game = createGame({
      id: "g",
      playerIds: Array.from({ length: 8 }, (_, i) => `p${i + 1}`),
      roleSetup: { [ROLES.JAMMER]: 1 },
      random: createSeededRandom(1),
      now: START,
    });
    const [target] = humansOf(game);
    const head = headOf(game);
    const tryRoles = (roleIds) =>
      submitNightAction(game, head, {
        kind: NIGHT_ACTIONS.ABDUCT,
        targetIds: [target],
        roleIds,
      }).error;
    assert.equal(tryRoles([ROLES.HYPNOTIST]), GAME_ERRORS.INVALID_ROLE_CHOICE);
    assert.equal(tryRoles([ROLES.HEAD_ALIEN]), GAME_ERRORS.INVALID_ROLE_CHOICE);
    assert.equal(tryRoles([]), GAME_ERRORS.INVALID_ROLE_CHOICE);
    assert.equal(tryRoles("jammer"), GAME_ERRORS.INVALID_ROLE_CHOICE);
    assert.equal(tryRoles([ROLES.JAMMER]), undefined);
  });

  it("never gives one role to two players (16+ players)", () => {
    const game = newGame(16);
    const [a, b] = humansOf(game);
    const head = headOf(game);
    assert.equal(
      submitNightAction(game, head, {
        kind: NIGHT_ACTIONS.ABDUCT,
        targetIds: [a, b],
        roleIds: [ROLES.JAMMER, ROLES.JAMMER],
      }).error,
      GAME_ERRORS.INVALID_ROLE_CHOICE,
    );
    const ok = act(game, head, NIGHT_ACTIONS.ABDUCT, [a, b], {
      roleIds: [ROLES.REGULAR_ALIEN, ROLES.REGULAR_ALIEN],
    });
    const dawn = runTo(ok, PHASES.DAWN);
    assert.equal(dawn.players[a].role, ROLES.REGULAR_ALIEN);
    assert.equal(dawn.players[b].role, ROLES.REGULAR_ALIEN);
  });

  it("lets a new role act from the next night, not the night it is given", () => {
    let game = newGame();
    const [target] = humansOf(game);
    game = act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [target], {
      roleIds: [ROLES.JAMMER],
    });
    game = runTo(game, PHASES.DAWN);
    assert.equal(game.players[target].roleSinceRound, 2);
    game = nextNight(game);
    assert.equal(getNightPrompt(game, target).kind, NIGHT_ACTIONS.JAM);

    const early = structuredClone(game);
    early.players[target].roleSinceRound = early.round + 1;
    assert.equal(getNightPrompt(early, target).kind, NIGHT_ACTIONS.FAKE);
  });
});

describe("Jammer", () => {
  it("tells every target the same thing: human, alien, or the Head", () => {
    const base = newGame();
    const [jammer, human] = humansOf(base);
    const texts = [];
    for (const target of [human, headOf(base)]) {
      let game = giveRole(base, jammer, ROLES.JAMMER);
      game = runTo(act(game, jammer, NIGHT_ACTIONS.JAM, [target]), PHASES.DAWN);
      assert.deepEqual(noticeKinds(game, target), [NOTICE_KINDS.JAMMED]);
      texts.push(game.dawn.notices[target][0].text);
    }
    assert.equal(texts[0], texts[1]);
    assert.equal(texts[0], "You were jammed tonight.");
  });

  it("has no effect on aliens (the Head still abducts)", () => {
    let game = newGame();
    const [jammer, victim] = humansOf(game);
    game = giveRole(game, jammer, ROLES.JAMMER);
    game = act(game, jammer, NIGHT_ACTIONS.JAM, [headOf(game)]);
    game = act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [victim]);
    game = runTo(game, PHASES.DAWN);
    assert.equal(game.players[victim].team, TEAMS.ALIENS);
  });

  it("can't pick the same player two nights in a row", () => {
    let game = newGame();
    const [jammer, x, y] = humansOf(game);
    game = giveRole(game, jammer, ROLES.JAMMER);
    assert.equal(
      getNightPrompt(game, jammer).targetIds.includes(jammer),
      false,
    );
    game = act(game, jammer, NIGHT_ACTIONS.JAM, [x]);
    game = nextNight(game);
    assert.equal(getNightPrompt(game, jammer).targetIds.includes(x), false);
    assert.equal(
      submitNightAction(game, jammer, {
        kind: NIGHT_ACTIONS.JAM,
        targetIds: [x],
      }).error,
      GAME_ERRORS.INVALID_TARGET,
    );
    game = act(game, jammer, NIGHT_ACTIONS.JAM, [y]);
    game = nextNight(game);
    assert.equal(getNightPrompt(game, jammer).targetIds.includes(x), true);
  });

  it("may skip, and then nobody is told anything", () => {
    let game = newGame();
    const [jammer] = humansOf(game);
    game = giveRole(game, jammer, ROLES.JAMMER);
    game = runTo(act(game, jammer, NIGHT_ACTIONS.JAM, []), PHASES.DAWN);
    for (const id of game.order) {
      assert.equal(noticeKinds(game, id).includes(NOTICE_KINDS.JAMMED), false);
    }
  });
});

describe("Hypnotist", () => {
  /** Night 1: the Hypnotist hypnotizes the victim; returns at Vote. */
  function hypnotized() {
    let game = newGame();
    const [hypnotist, victim, other] = humansOf(game);
    game = giveRole(game, hypnotist, ROLES.HYPNOTIST);
    game = act(game, hypnotist, NIGHT_ACTIONS.HYPNOTIZE, [victim]);
    game = runTo(game, PHASES.DAWN);
    return { game, hypnotist, victim, other };
  }

  it("tells the victim at dawn, without saying who", () => {
    const { game, hypnotist, victim } = hypnotized();
    assert.deepEqual(noticeKinds(game, victim), [NOTICE_KINDS.HYPNOTIZED]);
    assert.equal(game.dawn.notices[victim][0].text.includes(hypnotist), false);
    assert.equal(noticeKinds(game, hypnotist).length, 0);
    const view = getPlayerView(game, roomFor(game), victim, START);
    assert.equal(view.me.hypnotized, true);
  });

  it("copies the Hypnotist's ballot, changes included", () => {
    let { game, hypnotist, victim, other } = hypnotized();
    game = runTo(game, PHASES.VOTE);
    assert.equal(
      castVote(game, victim, { abstain: true }, START).error,
      GAME_ERRORS.HYPNOTIZED,
    );
    game = castVote(game, hypnotist, { targetId: other }, START).game;
    assert.deepEqual(game.vote.ballots[victim], { targetId: other });
    game = castVote(game, hypnotist, { targetId: victim }, START).game;
    assert.deepEqual(game.vote.ballots[victim], { targetId: victim });
    game = castVote(game, hypnotist, { abstain: true }, START).game;
    assert.deepEqual(game.vote.ballots[victim], { abstain: true });
  });

  it("counts the copied ballot in the result", () => {
    let { game, hypnotist, victim, other } = hypnotized();
    game = runTo(game, PHASES.VOTE);
    // 8 players need 5. Hypnotist + victim (copied) + 3 others = 5.
    const helpers = humansOf(game)
      .filter((id) => ![hypnotist, victim, other].includes(id))
      .slice(0, 3);
    for (const id of [hypnotist, ...helpers]) {
      game = castVote(game, id, { targetId: other }, START).game;
    }
    game = closeVote(game, START).game;
    assert.deepEqual(game.lastResult, {
      kind: VOTE_RESULTS.MISS,
      targetId: other,
      round: 1,
    });
  });

  it("waits for the Hypnotist; host close makes both Abstain", () => {
    let { game, hypnotist, victim } = hypnotized();
    game = runTo(game, PHASES.VOTE);
    for (const id of game.order.filter(
      (x) => x !== hypnotist && x !== victim,
    )) {
      game = castVote(game, id, { abstain: true }, START).game;
    }
    assert.equal(game.vote.lockDeadline, null, "not all in yet");
    const closed = closeVote(game, START).game;
    assert.deepEqual(closed.vote.ballots[hypnotist], { abstain: true });
    assert.deepEqual(closed.vote.ballots[victim], { abstain: true });
  });

  it("hides the copied ballot from the victim", () => {
    let { game, hypnotist, victim, other } = hypnotized();
    game = runTo(game, PHASES.VOTE);
    game = castVote(game, hypnotist, { targetId: other }, START).game;
    const view = getPlayerView(game, roomFor(game), victim, START);
    assert.equal(view.vote.myBallot, null);
    assert.equal(view.vote.canVote, false);
    assert.equal(view.vote.ballotsIn, 2);
  });

  it("lasts one vote, and works once per game", () => {
    let { game, hypnotist, victim } = hypnotized();
    game = nextNight(game);
    assert.equal(game.players[victim].hypnotizedBy, null);
    assert.equal(getNightPrompt(game, hypnotist).kind, NIGHT_ACTIONS.FAKE);
    game = runTo(game, PHASES.VOTE);
    assert.ok(castVote(game, victim, { abstain: true }, START).game);
  });

  it("can target anyone but themselves, the Head included", () => {
    let game = newGame();
    const [hypnotist] = humansOf(game);
    game = giveRole(game, hypnotist, ROLES.HYPNOTIST);
    const { targetIds } = getNightPrompt(game, hypnotist);
    assert.equal(targetIds.includes(hypnotist), false);
    assert.equal(targetIds.includes(headOf(game)), true);
  });
});

describe("Incubator", () => {
  /** Night 1: the Incubator plants an egg in the carrier. */
  function planted() {
    let game = newGame();
    const [incubator, carrier] = humansOf(game);
    game = giveRole(game, incubator, ROLES.INCUBATOR);
    game = act(game, incubator, NIGHT_ACTIONS.PLANT_EGG, [carrier]);
    game = runTo(game, PHASES.DAWN);
    return { game, incubator, carrier };
  }

  it("tells the carrier with a 2-night countdown", () => {
    const { game, carrier } = planted();
    assert.deepEqual(noticeKinds(game, carrier), [NOTICE_KINDS.EGG_PLANTED]);
    assert.match(
      game.dawn.notices[carrier][0].text,
      new RegExp(`hatches in ${INCUBATION_NIGHTS} nights.*Night 3`),
    );
    const view = getPlayerView(game, roomFor(game), carrier, START);
    assert.deepEqual(view.me.egg, { hatchRound: 3, nightsLeft: 2 });
  });

  it("keeps the carrier human until the end of Night N+2", () => {
    let { game, carrier } = planted();
    const aliens = countAliens(game);
    assert.equal(game.players[carrier].team, TEAMS.HUMANS);
    game = runTo(nextNight(game), PHASES.DAWN);
    assert.equal(game.round, 2);
    assert.equal(game.players[carrier].team, TEAMS.HUMANS);
    assert.equal(countAliens(game), aliens);
    game = runTo(nextNight(game), PHASES.DAWN);
    assert.equal(game.round, 3);
    assert.equal(game.players[carrier].team, TEAMS.ALIENS);
    assert.equal(game.players[carrier].role, ROLES.REGULAR_ALIEN);
    assert.equal(game.players[carrier].egg, null);
    assert.deepEqual(noticeKinds(game, carrier), [NOTICE_KINDS.EGG_HATCHED]);
  });

  it("works once per game", () => {
    let { game, incubator } = planted();
    game = nextNight(game);
    assert.equal(getNightPrompt(game, incubator).kind, NIGHT_ACTIONS.FAKE);
  });

  it("doesn't take on an alien: told only that, not spent", () => {
    let game = newGame();
    const [incubator] = humansOf(game);
    const head = headOf(game);
    game = giveRole(game, incubator, ROLES.INCUBATOR);
    game = runTo(
      act(game, incubator, NIGHT_ACTIONS.PLANT_EGG, [head]),
      PHASES.DAWN,
    );
    assert.deepEqual(noticeKinds(game, incubator), [
      NOTICE_KINDS.EGG_DIDNT_TAKE,
    ]);
    assert.equal(game.dawn.notices[incubator][0].text, "Your egg didn't take.");
    assert.deepEqual(noticeKinds(game, head), []);
    assert.equal(game.players[head].egg, null);
    assert.equal(game.players[incubator].spent.egg, false);

    // The next try must pick someone else; the one after may pick them.
    game = nextNight(game);
    const prompt = getNightPrompt(game, incubator);
    assert.equal(prompt.kind, NIGHT_ACTIONS.PLANT_EGG);
    assert.equal(prompt.targetIds.includes(head), false);
  });

  it("doesn't take on someone abducted the same night (steps in order)", () => {
    let game = newGame();
    const [incubator, target] = humansOf(game);
    game = giveRole(game, incubator, ROLES.INCUBATOR);
    game = act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [target]);
    game = act(game, incubator, NIGHT_ACTIONS.PLANT_EGG, [target]);
    game = runTo(game, PHASES.DAWN);
    assert.equal(game.players[target].egg, null);
    assert.deepEqual(noticeKinds(game, incubator), [
      NOTICE_KINDS.EGG_DIDNT_TAKE,
    ]);
    assert.deepEqual(noticeKinds(game, target), [NOTICE_KINDS.ABDUCTED]);
  });

  it("is wasted if the carrier is abducted before it hatches", () => {
    let { game, incubator, carrier } = planted();
    game = nextNight(game);
    game = act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [carrier]);
    game = runTo(game, PHASES.DAWN);
    assert.equal(game.players[carrier].egg, null);
    assert.deepEqual(noticeKinds(game, carrier), [NOTICE_KINDS.ABDUCTED]);
    assert.equal(game.players[incubator].spent.egg, true);
    game = runTo(nextNight(game), PHASES.DAWN);
    assert.equal(
      noticeKinds(game, carrier).includes(NOTICE_KINDS.EGG_HATCHED),
      false,
    );
  });

  it("shows the egg only to its carrier", () => {
    const { game, carrier } = planted();
    for (const id of game.order.filter((x) => x !== carrier)) {
      assert.equal(getPlayerView(game, roomFor(game), id, START).me.egg, null);
    }
  });
});

describe("Hive Mind", () => {
  it("reaches every alien, the Head included, and no human", () => {
    let game = newGame();
    const [hive, human] = humansOf(game);
    game = giveRole(game, hive, ROLES.HIVE_MIND);
    game = act(game, hive, NIGHT_ACTIONS.MESSAGE, [], { text: "Vote Name p3" });
    game = runTo(game, PHASES.DAWN);
    for (const id of [hive, headOf(game)]) {
      assert.deepEqual(noticeKinds(game, id), [NOTICE_KINDS.HIVE_MESSAGE]);
      assert.equal(
        game.dawn.notices[id][0].text,
        'A message from the Hive Mind: "Vote Name p3"',
      );
    }
    assert.deepEqual(noticeKinds(game, human), []);
  });

  it("includes players converted that night (abducted or hatched)", () => {
    let game = newGame();
    const [hive, incubator, carrier, abducted] = humansOf(game);
    game = giveRole(game, hive, ROLES.HIVE_MIND);
    game = giveRole(game, incubator, ROLES.INCUBATOR);
    game = act(game, incubator, NIGHT_ACTIONS.PLANT_EGG, [carrier]);
    game = runTo(game, PHASES.DAWN);
    game = nextNight(game);
    game = nextNight(runTo(game, PHASES.DAWN));
    // Night 3: the egg hatches and the Head abducts someone else.
    game = act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [abducted]);
    game = act(game, hive, NIGHT_ACTIONS.MESSAGE, [], { text: "hi" });
    game = runTo(game, PHASES.DAWN);
    for (const id of [carrier, abducted]) {
      assert.ok(noticeKinds(game, id).includes(NOTICE_KINDS.HIVE_MESSAGE), id);
    }
  });

  it("allows up to the character limit, and skipping", () => {
    let game = newGame();
    const [hive] = humansOf(game);
    game = giveRole(game, hive, ROLES.HIVE_MIND);
    const send = (text) =>
      submitNightAction(game, hive, {
        kind: NIGHT_ACTIONS.MESSAGE,
        targetIds: [],
        text,
      });
    assert.ok(send("x".repeat(HIVE_MIND_CHAR_LIMIT)).game);
    assert.equal(
      send("x".repeat(HIVE_MIND_CHAR_LIMIT + 1)).error,
      GAME_ERRORS.MESSAGE_TOO_LONG,
    );
    const quiet = runTo(send("   ").game, PHASES.DAWN);
    assert.deepEqual(noticeKinds(quiet, headOf(quiet)), []);
  });
});

describe("night order", () => {
  it("jams before the abduction, so a target can get both notices", () => {
    let game = newGame();
    const [jammer, target] = humansOf(game);
    game = giveRole(game, jammer, ROLES.JAMMER);
    game = act(game, jammer, NIGHT_ACTIONS.JAM, [target]);
    game = act(game, headOf(game), NIGHT_ACTIONS.ABDUCT, [target]);
    game = runTo(game, PHASES.DAWN);
    assert.deepEqual(noticeKinds(game, target), [
      NOTICE_KINDS.JAMMED,
      NOTICE_KINDS.ABDUCTED,
    ]);
  });
});
