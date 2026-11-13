/**
 * @file Unit tests for game setup: role setup checks, presets, dealing,
 * and the numbers fixed at the start. Rulebook "Setup", "Presets and
 * copies per role", "Voting", and "Tunable variables".
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GAME_ERRORS, TEAMS } from "../../../shared/game.js";
import { MAX_PLAYERS, MIN_PLAYERS } from "../../src/game/constants.js";
import { createSeededRandom } from "../../src/game/random.js";
import {
  COPIES,
  ROLES,
  getRole,
  selectableRoles,
} from "../../src/game/roles.js";
import {
  checkStart,
  dealRoles,
  deriveSettings,
  getAvailablePreset,
  getPreset,
  moreThanHalf,
  validateRoleSetup,
} from "../../src/game/setup.js";

const RULES_ONLY = { requireAvailable: false };
const SEEDS = [1, 2, 3, 42, 2026];
const HEAD_SPREAD_SEEDS = 60;
const MIN_DISTINCT_HEADS = 4;

/** Player ids p1..pN. */
function playerIds(count) {
  return Array.from({ length: count }, (_, index) => `p${index + 1}`);
}

/** Every lobby size the rulebook allows. */
function everyLobbySize() {
  return Array.from(
    { length: MAX_PLAYERS - MIN_PLAYERS + 1 },
    (_, index) => MIN_PLAYERS + index,
  );
}

describe("moreThanHalf", () => {
  it("is the smallest number above half", () => {
    assert.equal(moreThanHalf(5), 3);
    assert.equal(moreThanHalf(10), 6);
    assert.equal(moreThanHalf(11), 6);
    assert.equal(moreThanHalf(20), 11);
  });
});

describe("deriveSettings", () => {
  it("matches the rulebook examples", () => {
    // "Voting": 6 votes in a 10-player game.
    assert.equal(deriveSettings(10).voteThreshold, 6);
    // "Tunable variables": round limit 8 at 10, 10 at 15, 8 at 20.
    assert.equal(deriveSettings(10).roundLimit, 8);
    assert.equal(deriveSettings(15).roundLimit, 10);
    assert.equal(deriveSettings(20).roundLimit, 8);
  });

  it("uses the agreed round limit for every size (Rule Question 18)", () => {
    const expected = {
      5: 6,
      6: 8,
      7: 6,
      8: 7,
      9: 7,
      10: 8,
      11: 8,
      12: 9,
      13: 9,
      14: 10,
      15: 10,
      16: 7,
      17: 7,
      18: 8,
      19: 8,
      20: 8,
    };
    for (const size of everyLobbySize()) {
      assert.equal(
        deriveSettings(size).roundLimit,
        expected[size],
        `round limit for ${size} players`,
      );
    }
  });

  it("sets the abduction pace by lobby size", () => {
    assert.deepEqual(
      [5, 6, 7, 15, 16, 20].map((size) => {
        const { abductionInterval, abductionsPerNight } = deriveSettings(size);
        return [abductionInterval, abductionsPerNight];
      }),
      [
        [2, 1],
        [2, 1],
        [1, 1],
        [1, 1],
        [1, 2],
        [1, 2],
      ],
    );
  });

  it("sets the threshold and majority to more than half", () => {
    for (const size of everyLobbySize()) {
      const settings = deriveSettings(size);
      assert.equal(settings.voteThreshold, Math.floor(size / 2) + 1);
      assert.equal(settings.alienWinCount, Math.floor(size / 2) + 1);
    }
  });
});

describe("validateRoleSetup", () => {
  it("accepts an empty setup (everyone else is a Civilian)", () => {
    assert.equal(validateRoleSetup({}), null);
  });

  it("accepts every preset under the rules", () => {
    for (const size of everyLobbySize()) {
      assert.equal(validateRoleSetup(getPreset(size), RULES_ONLY), null);
    }
  });

  it("rejects bad shapes and unknown or non-selectable roles", () => {
    const invalid = GAME_ERRORS.ROLE_SETUP_INVALID;
    assert.equal(validateRoleSetup(null), invalid);
    assert.equal(validateRoleSetup([]), invalid);
    assert.equal(validateRoleSetup({ wizard: 1 }), invalid);
    assert.equal(validateRoleSetup({ [ROLES.HEAD_ALIEN]: 1 }), invalid);
    assert.equal(validateRoleSetup({ [ROLES.CIVILIAN]: 2 }), invalid);
    assert.equal(
      validateRoleSetup({ [ROLES.DOCTOR]: -1 }, RULES_ONLY),
      invalid,
    );
    assert.equal(
      validateRoleSetup({ [ROLES.DOCTOR]: 0.5 }, RULES_ONLY),
      invalid,
    );
  });

  it("allows one copy of single roles and one pair of Twins", () => {
    for (const role of selectableRoles()) {
      const limited = role.copies === COPIES.ONE || role.copies === COPIES.PAIR;
      if (!limited || role.pairedWith) {
        continue;
      }
      assert.equal(validateRoleSetup({ [role.id]: 1 }, RULES_ONLY), null);
      assert.equal(
        validateRoleSetup({ [role.id]: 2 }, RULES_ONLY),
        GAME_ERRORS.ROLE_SETUP_INVALID,
        role.id,
      );
    }
  });

  it("allows several Conspiracy Theorists and Radio Operators", () => {
    const setup = {
      [ROLES.CONSPIRACY_THEORIST]: 3,
      [ROLES.RADIO_OPERATOR]: 2,
      [ROLES.HIVE_MIND]: 1,
    };
    assert.equal(validateRoleSetup(setup, RULES_ONLY), null);
  });

  it("requires the Hive Mind and Radio Operator together", () => {
    assert.equal(
      validateRoleSetup({ [ROLES.HIVE_MIND]: 1 }, RULES_ONLY),
      GAME_ERRORS.PAIRED_ROLES,
    );
    assert.equal(
      validateRoleSetup({ [ROLES.RADIO_OPERATOR]: 1 }, RULES_ONLY),
      GAME_ERRORS.PAIRED_ROLES,
    );
  });
});

describe("checkStart", () => {
  it('needs 5 to 20 players ("Setup")', () => {
    assert.equal(checkStart(MIN_PLAYERS - 1, {}), GAME_ERRORS.TOO_FEW_PLAYERS);
    assert.equal(checkStart(MIN_PLAYERS, {}), null);
    assert.equal(checkStart(MAX_PLAYERS, {}), null);
    assert.equal(checkStart(MAX_PLAYERS + 1, {}), GAME_ERRORS.TOO_MANY_PLAYERS);
  });

  it("rejects more human roles than non-Head players", () => {
    // 5 players: the Head plus 4 humans. Twins count as two.
    const fiveSlots = {
      [ROLES.DOCTOR]: 1,
      [ROLES.HUNTER]: 1,
      [ROLES.TINFOIL_HATTER]: 1,
      [ROLES.TWINS]: 1,
    };
    assert.equal(
      checkStart(5, fiveSlots, RULES_ONLY),
      GAME_ERRORS.TOO_MANY_ROLES,
    );
    assert.equal(checkStart(6, fiveSlots, RULES_ONLY), null);
  });

  it("accepts the preset for every lobby size", () => {
    for (const size of everyLobbySize()) {
      assert.equal(checkStart(size, getPreset(size), RULES_ONLY), null);
    }
  });
});

describe("getAvailablePreset", () => {
  it("only uses available roles and keeps pairs intact", () => {
    for (const size of everyLobbySize()) {
      const preset = getAvailablePreset(size);
      assert.equal(validateRoleSetup(preset), null, `size ${size}`);
      for (const roleId of Object.keys(preset)) {
        assert.equal(getRole(roleId).available, true);
      }
    }
  });
});

describe("dealRoles", () => {
  it("deals the preset exactly for every lobby size", () => {
    for (const size of everyLobbySize()) {
      const setup = getPreset(size);
      for (const seed of SEEDS) {
        const ids = playerIds(size);
        const dealt = dealRoles(ids, setup, createSeededRandom(seed));
        const label = `${size} players, seed ${seed}`;

        assert.deepEqual(Object.keys(dealt).sort(), [...ids].sort(), label);

        const heads = ids.filter((id) => dealt[id].isHead);
        assert.equal(heads.length, 1, label);
        const head = dealt[heads[0]];
        assert.equal(head.role, ROLES.HEAD_ALIEN, label);
        assert.equal(head.team, TEAMS.ALIENS, label);
        assert.equal(head.humanRole, null, label);

        const humans = ids.filter((id) => !dealt[id].isHead);
        for (const id of humans) {
          assert.equal(dealt[id].team, TEAMS.HUMANS, label);
          assert.equal(dealt[id].humanRole, dealt[id].role, label);
          assert.equal(getRole(dealt[id].role).team, TEAMS.HUMANS, label);
        }

        const count = (roleId) =>
          ids.filter((id) => dealt[id].role === roleId).length;
        let special = 0;
        for (const [roleId, copies] of Object.entries(setup)) {
          if (getRole(roleId).team === TEAMS.ALIENS) {
            // Alien roles are never dealt ("Setup", Dealing).
            assert.equal(count(roleId), 0, `${label} ${roleId}`);
            continue;
          }
          const players = roleId === ROLES.TWINS ? copies * 2 : copies;
          assert.equal(count(roleId), players, `${label} ${roleId}`);
          special += players;
        }
        assert.equal(count(ROLES.CIVILIAN), humans.length - special, label);
      }
    }
  });

  it("links the twins to each other", () => {
    const ids = playerIds(10);
    const dealt = dealRoles(ids, { [ROLES.TWINS]: 1 }, createSeededRandom(7));
    const twins = ids.filter((id) => dealt[id].role === ROLES.TWINS);
    assert.equal(twins.length, 2);
    assert.equal(dealt[twins[0]].twinId, twins[1]);
    assert.equal(dealt[twins[1]].twinId, twins[0]);
    for (const id of ids.filter((entry) => !twins.includes(entry))) {
      assert.equal(dealt[id].twinId, null);
    }
  });

  it("picks the Head at random", () => {
    const ids = playerIds(MIN_PLAYERS);
    const heads = new Set();
    for (let seed = 0; seed < HEAD_SPREAD_SEEDS; seed += 1) {
      const dealt = dealRoles(ids, {}, createSeededRandom(seed));
      heads.add(ids.find((id) => dealt[id].isHead));
    }
    assert.ok(heads.size >= MIN_DISTINCT_HEADS, `heads: ${[...heads]}`);
  });

  it("makes everyone but the Head a Civilian with no roles picked", () => {
    const ids = playerIds(MIN_PLAYERS);
    const dealt = dealRoles(ids, {}, createSeededRandom(3));
    const roles = ids.map((id) => dealt[id].role).sort();
    assert.deepEqual(
      roles,
      [
        ROLES.CIVILIAN,
        ROLES.CIVILIAN,
        ROLES.CIVILIAN,
        ROLES.CIVILIAN,
        ROLES.HEAD_ALIEN,
      ].sort(),
    );
  });
});
