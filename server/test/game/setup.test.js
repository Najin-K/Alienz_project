/**
 * @file Unit tests for game setup: the start check, dealing, and the
 * numbers fixed at the start. Rulebook "Setup", "Voting", and "Tunable
 * variables".
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GAME_ERRORS, TEAMS } from "../../../shared/game.js";
import { MAX_PLAYERS, MIN_PLAYERS } from "../../src/game/constants.js";
import { createSeededRandom } from "../../src/game/random.js";
import { ROLES } from "../../src/game/roles.js";
import {
  checkStart,
  dealRoles,
  deriveSettings,
  moreThanHalf,
} from "../../src/game/setup.js";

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

describe("checkStart", () => {
  it('needs 5 to 20 players ("Setup")', () => {
    assert.equal(checkStart(MIN_PLAYERS - 1), GAME_ERRORS.TOO_FEW_PLAYERS);
    assert.equal(checkStart(MIN_PLAYERS), null);
    assert.equal(checkStart(MAX_PLAYERS), null);
    assert.equal(checkStart(MAX_PLAYERS + 1), GAME_ERRORS.TOO_MANY_PLAYERS);
  });
});

describe("dealRoles", () => {
  it("deals exactly one Head for every lobby size", () => {
    for (const size of everyLobbySize()) {
      for (const seed of SEEDS) {
        const ids = playerIds(size);
        const dealt = dealRoles(ids, createSeededRandom(seed));
        const label = `${size} players, seed ${seed}`;

        assert.deepEqual(Object.keys(dealt).sort(), [...ids].sort(), label);

        const heads = ids.filter((id) => dealt[id].isHead);
        assert.equal(heads.length, 1, label);
        assert.equal(dealt[heads[0]].role, ROLES.HEAD_ALIEN, label);
        assert.equal(dealt[heads[0]].team, TEAMS.ALIENS, label);

        for (const id of ids.filter((entry) => entry !== heads[0])) {
          assert.equal(dealt[id].team, TEAMS.HUMANS, label);
        }
      }
    }
  });

  it("picks the Head at random", () => {
    const ids = playerIds(MIN_PLAYERS);
    const heads = new Set();
    for (let seed = 0; seed < HEAD_SPREAD_SEEDS; seed += 1) {
      const dealt = dealRoles(ids, createSeededRandom(seed));
      heads.add(ids.find((id) => dealt[id].isHead));
    }
    assert.ok(heads.size >= MIN_DISTINCT_HEADS, `heads: ${[...heads]}`);
  });

  it("makes everyone but the Head a Civilian", () => {
    const ids = playerIds(MIN_PLAYERS);
    const dealt = dealRoles(ids, createSeededRandom(3));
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
