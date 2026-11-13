/**
 * @file Unit tests for the shared role text the Roles sheet shows
 * (shared/roles.js) and how the server's catalog uses it. Rulebook
 * "Alien roles", "Human roles", and "Night resolution order".
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TEAMS } from "../../../shared/game.js";
import { NIGHT_ORDER, ROLE_INFO } from "../../../shared/roles.js";
import { ROLES, ROLE_CATALOG } from "../../src/game/roles.js";

/** Steps in "Night resolution order". */
const NIGHT_STEPS = 10;

describe("shared role text", () => {
  it("has text for every role in the catalog, in the same order", () => {
    assert.deepEqual(Object.keys(ROLE_INFO), Object.keys(ROLE_CATALOG));
    assert.deepEqual(
      Object.keys(ROLE_INFO).sort(),
      Object.values(ROLES).sort(),
    );
  });

  it("gives the catalog its id, name, team, and summary", () => {
    for (const [id, text] of Object.entries(ROLE_INFO)) {
      const role = ROLE_CATALOG[id];
      assert.equal(role.id, id);
      assert.equal(role.name, text.name);
      assert.equal(role.team, text.team);
      assert.equal(role.summary, text.summary);
    }
  });

  it("fills every field the Roles sheet shows", () => {
    for (const text of Object.values(ROLE_INFO)) {
      assert.ok(Object.values(TEAMS).includes(text.team), text.id);
      assert.ok(text.name && text.summary && text.uses, text.id);
      assert.ok(text.ability === null || text.ability.length > 0, text.id);
      assert.ok(Array.isArray(text.notes) && text.notes.length > 0, text.id);
    }
  });

  it("numbers the night order 1 to 10", () => {
    assert.deepEqual(
      NIGHT_ORDER.map(({ step }) => step),
      Array.from({ length: NIGHT_STEPS }, (_, index) => index + 1),
    );
  });

  it("puts each acting role on a step of the night order", () => {
    const steps = new Set(NIGHT_ORDER.map(({ step }) => step));
    for (const text of Object.values(ROLE_INFO)) {
      if (text.nightStep !== null) {
        assert.ok(steps.has(text.nightStep), text.id);
      }
    }
  });

  it("matches the rulebook order of night actions", () => {
    const stepOf = (id) => ROLE_INFO[id].nightStep;
    assert.deepEqual(
      [
        ROLES.JAMMER,
        ROLES.TINFOIL_HATTER,
        ROLES.HUNTER,
        ROLES.HEAD_ALIEN,
        ROLES.INCUBATOR,
        ROLES.HYPNOTIST,
        ROLES.CONSPIRACY_THEORIST,
        ROLES.DOCTOR,
      ].map(stepOf),
      [1, 2, 3, 4, 5, 6, 7, 8],
    );
  });
});
