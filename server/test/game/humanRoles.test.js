/**
 * @file Unit tests for Milestone 4: Tinfoil Hatter, Hunter, Conspiracy
 * Theorist, Doctor, Twins, Radio Operator, and their interactions with the
 * Head and the alien roles, in "Night resolution order".
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NIGHT_ACTIONS as A,
  OUTCOME_REASONS,
  PHASES,
  TEAMS,
} from "../../../shared/game.js";
import {
  advance,
  closeVote,
  createGame,
  getNightPrompt,
  nextDeadline,
  submitNightAction,
} from "../../src/game/engine.js";
import { NOTICE_KINDS as N } from "../../src/game/messages.js";
import { garble } from "../../src/game/night.js";
import { createSeededRandom } from "../../src/game/random.js";
import { ROLES } from "../../src/game/roles.js";
import { getPlayerView } from "../../src/game/view.js";

const START = 4_000_000;

/**
 * An 8-player game (abductions every night) with every alien role
 * enabled. Dealt human roles are reset to Civilian so each test assigns
 * exactly the roles it needs.
 */
function newGame() {
  const game = createGame({
    id: "g",
    playerIds: Array.from({ length: 8 }, (_, i) => `p${i + 1}`),
    roleSetup: {
      [ROLES.JAMMER]: 1,
      [ROLES.HYPNOTIST]: 1,
      [ROLES.INCUBATOR]: 1,
      [ROLES.HIVE_MIND]: 1,
      [ROLES.RADIO_OPERATOR]: 2,
    },
    random: createSeededRandom(5),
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

const headOf = (game) => game.order.find((id) => game.players[id].isHead);
const others = (game) => game.order.filter((id) => !game.players[id].isHead);

/** Test setup: give players roles directly. Aliens keep a Civilian
 * human role so a cure has something to restore. */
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

function runTo(game, phase, random) {
  let current = game;
  while (current.phase !== phase) {
    current = advance(current, nextDeadline(current), random);
  }
  return current;
}

const dawn = (game, random) => runTo(game, PHASES.DAWN, random);
const nextNight = (game) =>
  runTo(closeVote(runTo(game, PHASES.VOTE), START).game, PHASES.NIGHT);
const kinds = (game, id) => (game.dawn.notices[id] ?? []).map((n) => n.kind);
const room = (game) => ({
  hostId: game.order[0],
  members: game.order.map((id) => ({ id, name: `N${id}`, connected: true })),
});
const view = (game, id) => getPlayerView(game, room(game), id, START);

describe("Tinfoil Hatter", () => {
  it("blocks an abduction; the Head and the protected player are told", () => {
    let game = newGame();
    const [hatter, target] = others(game);
    game = roles(game, [[hatter, ROLES.TINFOIL_HATTER]]);
    game = act(game, hatter, A.HAT, [target]);
    game = dawn(act(game, headOf(game), A.ABDUCT, [target]));
    assert.equal(game.players[target].team, TEAMS.HUMANS);
    assert.deepEqual(kinds(game, headOf(game)), [N.ABDUCTION_BLOCKED]);
    assert.deepEqual(kinds(game, target), [N.HAT_PROTECTED]);
    assert.equal(
      view(game, headOf(game)).dawn.notices[0].text,
      `Your abduction of N${target} was blocked.`,
    );
  });

  it('blocks eggs and hypnosis: told "didn\'t take", not spent', () => {
    let game = newGame();
    const [hatter, target, incubator, hypnotist] = others(game);
    game = roles(game, [
      [hatter, ROLES.TINFOIL_HATTER],
      [incubator, ROLES.INCUBATOR, TEAMS.ALIENS],
      [hypnotist, ROLES.HYPNOTIST, TEAMS.ALIENS],
    ]);
    game = act(game, hatter, A.HAT, [target]);
    game = act(game, incubator, A.PLANT_EGG, [target]);
    game = dawn(act(game, hypnotist, A.HYPNOTIZE, [target]));
    assert.equal(game.players[target].egg, null);
    assert.equal(game.players[target].hypnotizedBy, null);
    assert.deepEqual(kinds(game, incubator), [N.EGG_DIDNT_TAKE]);
    assert.deepEqual(kinds(game, hypnotist), [N.HYPNOSIS_DIDNT_TAKE]);
    assert.equal(game.players[incubator].spent.egg, false);
    assert.equal(game.players[hypnotist].spent.hypnosis, false);
    assert.deepEqual(kinds(game, target), []);
  });

  it("may hat themselves, but one player at most 2 nights in a row", () => {
    let game = newGame();
    const [hatter] = others(game);
    game = roles(game, [[hatter, ROLES.TINFOIL_HATTER]]);
    for (let night = 1; night <= 2; night += 1) {
      assert.ok(getNightPrompt(game, hatter).targetIds.includes(hatter));
      game = nextNight(act(game, hatter, A.HAT, [hatter]));
    }
    assert.equal(
      getNightPrompt(game, hatter).targetIds.includes(hatter),
      false,
    );
  });

  it("fails when jammed", () => {
    let game = newGame();
    const [hatter, target, jammer] = others(game);
    game = roles(game, [
      [hatter, ROLES.TINFOIL_HATTER],
      [jammer, ROLES.JAMMER, TEAMS.ALIENS],
    ]);
    game = act(game, jammer, A.JAM, [hatter]);
    game = act(game, hatter, A.HAT, [target]);
    game = dawn(act(game, headOf(game), A.ABDUCT, [target]));
    assert.equal(game.players[target].team, TEAMS.ALIENS);
    assert.deepEqual(kinds(game, hatter), [N.JAMMED]);
  });
});

describe("Hunter", () => {
  it("trap fires on the Head's abduction, even with a hat or a jam", () => {
    let game = newGame();
    const [hunter, hatter, jammer] = others(game);
    game = roles(game, [
      [hunter, ROLES.HUNTER],
      [hatter, ROLES.TINFOIL_HATTER],
      [jammer, ROLES.JAMMER, TEAMS.ALIENS],
    ]);
    game = act(game, hunter, A.SET_TRAP, [], { set: true });
    game = act(game, hatter, A.HAT, [hunter]);
    game = act(game, jammer, A.JAM, [hunter]);
    game = act(game, headOf(game), A.ABDUCT, [hunter]);
    game = advance(game, game.deadline);
    assert.equal(game.phase, PHASES.OVER);
    assert.deepEqual(game.outcome, {
      winner: TEAMS.HUMANS,
      reason: OUTCOME_REASONS.TRAP,
      headId: headOf(game),
    });
    const over = view(game, game.order[0]).over;
    assert.deepEqual(over.head, { id: headOf(game), name: `N${headOf(game)}` });
    assert.match(over.text, /Hunter's trap caught/);
  });

  it("is used up when set, whether or not the Head visits", () => {
    let game = newGame();
    const [hunter] = others(game);
    game = roles(game, [[hunter, ROLES.HUNTER]]);
    game = dawn(act(game, hunter, A.SET_TRAP, [], { set: true }));
    assert.equal(game.players[hunter].spent.trap, true);
    game = nextNight(game);
    assert.equal(getNightPrompt(game, hunter).kind, A.FAKE);
    game = act(game, headOf(game), A.ABDUCT, [hunter]);
    assert.equal(dawn(game).players[hunter].team, TEAMS.ALIENS);
  });

  it("isn't triggered by other alien abilities, or when not set", () => {
    let game = newGame();
    const [hunter, incubator] = others(game);
    game = roles(game, [
      [hunter, ROLES.HUNTER],
      [incubator, ROLES.INCUBATOR, TEAMS.ALIENS],
    ]);
    game = act(game, hunter, A.SET_TRAP, [], { set: true });
    game = dawn(act(game, incubator, A.PLANT_EGG, [hunter]));
    assert.equal(game.phase, PHASES.DAWN);
    game = nextNight(game);
    game = act(game, headOf(game), A.ABDUCT, [hunter]);
    assert.equal(dawn(game).players[hunter].team, TEAMS.ALIENS);
  });
});

describe("Conspiracy Theorist", () => {
  it("learns how many of three players are aliens (Head counts)", () => {
    let game = newGame();
    const [ct, a, b, alien, carrier] = others(game);
    game = roles(game, [
      [ct, ROLES.CONSPIRACY_THEORIST],
      [alien, ROLES.REGULAR_ALIEN, TEAMS.ALIENS],
    ]);
    game.players[carrier].egg = {
      plantedRound: 0,
      hatchRound: 9,
      incubatorId: alien,
    };
    const prompt = getNightPrompt(game, ct);
    assert.equal(prompt.exactTargets, 3);
    assert.equal(prompt.targetIds.includes(ct), false);
    game = dawn(act(game, ct, A.CHECK, [headOf(game), alien, carrier]));
    assert.equal(game.dawn.notices[ct][0].count, 2);
    assert.equal(
      view(game, ct).dawn.notices[0].text,
      `Of N${headOf(game)}, N${alien}, and N${carrier}: 2 are aliens.`,
    );
    game = nextNight(game);
    game = dawn(act(game, ct, A.CHECK, [a, b, carrier]));
    assert.equal(game.dawn.notices[ct][0].count, 0);
  });

  it("sees a same-night abduction but not a same-night cure", () => {
    let game = newGame();
    const [ct, doctor, abducted, alien, x] = others(game);
    game = roles(game, [
      [ct, ROLES.CONSPIRACY_THEORIST],
      [doctor, ROLES.DOCTOR],
      [alien, ROLES.REGULAR_ALIEN, TEAMS.ALIENS],
    ]);
    game = act(game, headOf(game), A.ABDUCT, [abducted]);
    game = act(game, doctor, A.HEAL, [alien]);
    game = dawn(act(game, ct, A.CHECK, [abducted, alien, x]));
    assert.equal(game.dawn.notices[ct][0].count, 2);
    assert.equal(game.players[alien].team, TEAMS.HUMANS);
  });

  it("still checks if abducted that night; gets nothing if jammed", () => {
    let game = newGame();
    const [ct, a, b, jammer, ct2] = others(game);
    game = roles(game, [
      [ct, ROLES.CONSPIRACY_THEORIST],
      [ct2, ROLES.CONSPIRACY_THEORIST],
      [jammer, ROLES.JAMMER, TEAMS.ALIENS],
    ]);
    game = act(game, headOf(game), A.ABDUCT, [ct]);
    game = act(game, ct, A.CHECK, [a, b, jammer]);
    game = act(game, jammer, A.JAM, [ct2]);
    game = dawn(act(game, ct2, A.CHECK, [a, b, jammer]));
    assert.ok(kinds(game, ct).includes(N.CHECK_RESULT));
    assert.deepEqual(kinds(game, ct2), [N.JAMMED]);
  });

  it("needs all three picks for a result", () => {
    let game = newGame();
    const [ct, a, b] = others(game);
    game = roles(game, [[ct, ROLES.CONSPIRACY_THEORIST]]);
    game = dawn(act(game, ct, A.CHECK, [a, b]));
    assert.deepEqual(kinds(game, ct), []);
  });
});

describe("Doctor", () => {
  it("cures an alien: old role back, role gone, told; Doctor isn't", () => {
    let game = newGame();
    const [doctor, jammer] = others(game);
    game = roles(game, [
      [doctor, ROLES.DOCTOR],
      [jammer, ROLES.JAMMER, TEAMS.ALIENS],
    ]);
    game = dawn(act(game, doctor, A.HEAL, [jammer]));
    assert.equal(game.players[jammer].team, TEAMS.HUMANS);
    assert.equal(game.players[jammer].role, ROLES.CIVILIAN);
    assert.deepEqual(kinds(game, jammer), [N.CURED]);
    assert.deepEqual(kinds(game, doctor), []);
    assert.ok(game.alienRolesGone.includes(ROLES.JAMMER));
    game = nextNight(game);
    assert.equal(
      getNightPrompt(game, headOf(game)).roleOptions.includes(ROLES.JAMMER),
      false,
    );
  });

  it("gives a safe round: the next night's abduction and egg fail", () => {
    let game = newGame();
    const [doctor, alien, incubator] = others(game);
    game = roles(game, [
      [doctor, ROLES.DOCTOR],
      [alien, ROLES.REGULAR_ALIEN, TEAMS.ALIENS],
      [incubator, ROLES.INCUBATOR, TEAMS.ALIENS],
    ]);
    game = nextNight(dawn(act(game, doctor, A.HEAL, [alien])));
    game = act(game, headOf(game), A.ABDUCT, [alien]);
    game = dawn(act(game, incubator, A.PLANT_EGG, [alien]));
    assert.equal(game.players[alien].team, TEAMS.HUMANS);
    assert.equal(game.players[alien].egg, null);
    assert.deepEqual(kinds(game, headOf(game)), [N.ABDUCTION_BLOCKED]);
    assert.deepEqual(kinds(game, incubator), [N.EGG_DIDNT_TAKE]);
    game = nextNight(game);
    game = dawn(act(game, headOf(game), A.ABDUCT, [alien]));
    assert.equal(game.players[alien].team, TEAMS.ALIENS, "safe round over");
  });

  it("does nothing on the Head or a human without an egg", () => {
    let game = newGame();
    const [doctor, human] = others(game);
    game = roles(game, [[doctor, ROLES.DOCTOR]]);
    let healed = dawn(act(game, doctor, A.HEAL, [headOf(game)]));
    assert.equal(healed.players[headOf(game)].team, TEAMS.ALIENS);
    healed = dawn(act(game, doctor, A.HEAL, [human]));
    assert.deepEqual(kinds(healed, human), []);
  });

  it("removes an egg; the carrier is told", () => {
    let game = newGame();
    const [doctor, carrier, incubator] = others(game);
    game = roles(game, [
      [doctor, ROLES.DOCTOR],
      [incubator, ROLES.INCUBATOR, TEAMS.ALIENS],
    ]);
    game = nextNight(dawn(act(game, incubator, A.PLANT_EGG, [carrier])));
    game = dawn(act(game, doctor, A.HEAL, [carrier]));
    assert.equal(game.players[carrier].egg, null);
    assert.deepEqual(kinds(game, carrier), [N.EGG_REMOVED]);
  });

  it("can heal self, not the same player two nights in a row", () => {
    let game = newGame();
    const [doctor] = others(game);
    game = roles(game, [[doctor, ROLES.DOCTOR]]);
    game = nextNight(act(game, doctor, A.HEAL, [doctor]));
    assert.equal(
      getNightPrompt(game, doctor).targetIds.includes(doctor),
      false,
    );
  });

  it("cures someone abducted the same night (in order)", () => {
    let game = newGame();
    const [doctor, target] = others(game);
    game = roles(game, [[doctor, ROLES.DOCTOR]]);
    game = act(game, headOf(game), A.ABDUCT, [target], {
      roleIds: [ROLES.JAMMER],
    });
    game = dawn(act(game, doctor, A.HEAL, [target]));
    assert.equal(game.players[target].team, TEAMS.HUMANS);
    assert.deepEqual(kinds(game, target), [N.ABDUCTED, N.CURED]);
    assert.ok(game.alienRolesGone.includes(ROLES.JAMMER));
  });

  it("still heals if abducted that night; fails if jammed", () => {
    let game = newGame();
    const [doctor, alien, doctor2, jammer] = others(game);
    game = roles(game, [
      [doctor, ROLES.DOCTOR],
      [alien, ROLES.REGULAR_ALIEN, TEAMS.ALIENS],
    ]);
    game = act(game, headOf(game), A.ABDUCT, [doctor]);
    game = dawn(act(game, doctor, A.HEAL, [alien]));
    assert.equal(game.players[alien].team, TEAMS.HUMANS);

    let jam = roles(newGame(), [
      [doctor2, ROLES.DOCTOR],
      [alien, ROLES.REGULAR_ALIEN, TEAMS.ALIENS],
      [jammer, ROLES.JAMMER, TEAMS.ALIENS],
    ]);
    jam = act(jam, jammer, A.JAM, [doctor2]);
    jam = dawn(act(jam, doctor2, A.HEAL, [alien]));
    assert.equal(jam.players[alien].team, TEAMS.ALIENS);
  });

  it("curing the Incubator removes its egg", () => {
    let game = newGame();
    const [doctor, carrier, incubator] = others(game);
    game = roles(game, [
      [doctor, ROLES.DOCTOR],
      [incubator, ROLES.INCUBATOR, TEAMS.ALIENS],
    ]);
    game = nextNight(dawn(act(game, incubator, A.PLANT_EGG, [carrier])));
    game = dawn(act(game, doctor, A.HEAL, [incubator]));
    assert.equal(game.players[carrier].egg, null);
    assert.deepEqual(kinds(game, carrier), [N.EGG_REMOVED]);
  });

  it(
    "a cured Hypnotist's hypnosis still applies; a cured Hive Mind's " +
      "last message still goes out",
    () => {
      let game = newGame();
      const [doctor, victim, hypnotist, hive] = others(game);
      game = roles(game, [
        [doctor, ROLES.DOCTOR],
        [hypnotist, ROLES.HYPNOTIST, TEAMS.ALIENS],
        [hive, ROLES.HIVE_MIND, TEAMS.ALIENS],
      ]);
      game = act(game, hypnotist, A.HYPNOTIZE, [victim]);
      game = act(game, hive, A.MESSAGE, [], { text: "last words" });
      game = act(game, doctor, A.HEAL, [hive]);
      game = dawn(game);
      assert.equal(game.players[victim].hypnotizedBy, hypnotist);
      assert.equal(game.players[hive].team, TEAMS.HUMANS);
      assert.ok(kinds(game, headOf(game)).includes(N.HIVE_MESSAGE));
    },
  );

  it("abilities used stay used after a cure", () => {
    let game = newGame();
    const [hunter, doctor] = others(game);
    game = roles(game, [
      [hunter, ROLES.HUNTER],
      [doctor, ROLES.DOCTOR],
    ]);
    game = nextNight(dawn(act(game, hunter, A.SET_TRAP, [], { set: true })));
    game = nextNight(dawn(act(game, headOf(game), A.ABDUCT, [hunter])));
    game = nextNight(dawn(act(game, doctor, A.HEAL, [hunter])));
    assert.equal(game.players[hunter].role, ROLES.HUNTER);
    assert.equal(getNightPrompt(game, hunter).kind, A.FAKE);
  });
});

describe("Twins", () => {
  it("the other twin is told on abduction or hatch, not egg or cure", () => {
    let game = newGame();
    const [t1, t2, incubator, doctor] = others(game);
    game = roles(game, [
      [t1, ROLES.TWINS],
      [t2, ROLES.TWINS],
      [incubator, ROLES.INCUBATOR, TEAMS.ALIENS],
      [doctor, ROLES.DOCTOR],
    ]);
    game.players[t1].twinId = t2;
    game.players[t2].twinId = t1;
    game = dawn(act(game, incubator, A.PLANT_EGG, [t1]));
    assert.deepEqual(kinds(game, t2), []);
    game = nextNight(game);
    game = dawn(nextNight(dawn(game)));
    assert.equal(game.players[t1].team, TEAMS.ALIENS);
    assert.deepEqual(kinds(game, t2), [N.TWIN_CONVERTED]);
    assert.equal(view(game, t1).me.twin, null);
    assert.equal(view(game, t2).me.twin.id, t1);
    game = dawn(act(nextNight(game), doctor, A.HEAL, [t1]));
    assert.deepEqual(kinds(game, t2), []);
    assert.equal(view(game, t1).me.twin.id, t2);
  });

  it("alerts on abduction", () => {
    let game = newGame();
    const [t1, t2] = others(game);
    game = roles(game, [
      [t1, ROLES.TWINS],
      [t2, ROLES.TWINS],
    ]);
    game.players[t1].twinId = t2;
    game.players[t2].twinId = t1;
    game = dawn(act(game, headOf(game), A.ABDUCT, [t2]));
    assert.deepEqual(kinds(game, t1), [N.TWIN_CONVERTED]);
  });
});

describe("Radio Operator", () => {
  it("gets the Hive Mind message through ~20% static, different each", () => {
    let game = newGame();
    const [hive, ro1, ro2] = others(game);
    game = roles(game, [
      [hive, ROLES.HIVE_MIND, TEAMS.ALIENS],
      [ro1, ROLES.RADIO_OPERATOR],
      [ro2, ROLES.RADIO_OPERATOR],
    ]);
    const text = "push the vote onto Jordan";
    game = dawn(
      act(game, hive, A.MESSAGE, [], { text }),
      createSeededRandom(3),
    );
    const heard = [ro1, ro2].map(
      (id) => game.dawn.notices[id][0].text.match(/"(.*)"/)[1],
    );
    for (const copy of heard) {
      assert.equal(copy.length, text.length);
      assert.equal([...copy].filter((c) => c === "_").length, 4);
    }
    assert.notEqual(heard[0], heard[1]);
    assert.deepEqual(kinds(game, ro1), [N.RADIO]);
  });

  it("is told when no message was sent; a jammed one gets only static", () => {
    let game = newGame();
    const [hive, ro1, ro2, jammer] = others(game);
    game = roles(game, [
      [hive, ROLES.HIVE_MIND, TEAMS.ALIENS],
      [ro1, ROLES.RADIO_OPERATOR],
      [ro2, ROLES.RADIO_OPERATOR],
      [jammer, ROLES.JAMMER, TEAMS.ALIENS],
    ]);
    assert.equal(getNightPrompt(game, ro1).kind, A.FAKE);
    const silent = dawn(game);
    assert.deepEqual(kinds(silent, ro1), [N.RADIO_SILENT]);
    game = act(game, hive, A.MESSAGE, [], { text: "abc" });
    game = dawn(act(game, jammer, A.JAM, [ro1]));
    assert.match(game.dawn.notices[ro1][1].text, /"___"/);
  });

  it("garble keeps spaces and punctuation", () => {
    const out = garble("Hi, you!", 100, createSeededRandom(1));
    assert.equal(out, "__, ___!");
  });
});
