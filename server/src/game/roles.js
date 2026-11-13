/**
 * @file Role catalog and presets. Copy limits and pairings come from the
 * rulebook sections "Setup" and "Presets and copies per role". Names,
 * teams, and player-facing text come from shared/roles.js, which the
 * client's Roles sheet also reads; the rulebook stays the source of truth
 * for how each role works.
 *
 * @version 1.0
 */

import { ROLES, ROLE_INFO } from "../../../shared/roles.js";

export { ROLES };

/** How many copies of a role a lobby may have. "Copies per lobby". */
export const COPIES = Object.freeze({
  /** Exactly one, always (the Head). */
  EXACTLY_ONE: "exactlyOne",
  /** Zero or one. */
  ONE: "one",
  /** Zero, or one or more. */
  ONE_OR_MORE: "oneOrMore",
  /** Zero or one pair (two players). */
  PAIR: "pair",
  /** Whoever is left (Civilians, Regular Aliens). */
  ANY: "any",
});

/** Players taken by one copy of a role. A Twins copy is a pair. */
const PLAYERS_PER_PAIR = 2;
const PLAYERS_PER_COPY = 1;

/**
 * Every RoleText field from shared/roles.js (id, name, team, summary, and
 * the Roles sheet text), plus these rules.
 *
 * @typedef {object} RoleInfo
 * @property {string} copies COPIES value.
 * @property {boolean} selectable Whether the host picks it in the lobby.
 * @property {string|null} pairedWith Role that must be enabled with it.
 * @property {boolean} available Whether this build can play the role.
 *   Roles switch on in the milestone that implements them.
 */

/** @type {Readonly<Record<string, RoleInfo>>} */
export const ROLE_CATALOG = Object.freeze({
  [ROLES.HEAD_ALIEN]: {
    ...ROLE_INFO[ROLES.HEAD_ALIEN],
    copies: COPIES.EXACTLY_ONE,
    selectable: false,
    pairedWith: null,
    available: true,
  },
  [ROLES.REGULAR_ALIEN]: {
    ...ROLE_INFO[ROLES.REGULAR_ALIEN],
    copies: COPIES.ANY,
    selectable: false,
    pairedWith: null,
    available: true,
  },
  [ROLES.HIVE_MIND]: {
    ...ROLE_INFO[ROLES.HIVE_MIND],
    copies: COPIES.ONE,
    selectable: true,
    pairedWith: ROLES.RADIO_OPERATOR,
    available: true,
  },
  [ROLES.JAMMER]: {
    ...ROLE_INFO[ROLES.JAMMER],
    copies: COPIES.ONE,
    selectable: true,
    pairedWith: null,
    available: true,
  },
  [ROLES.HYPNOTIST]: {
    ...ROLE_INFO[ROLES.HYPNOTIST],
    copies: COPIES.ONE,
    selectable: true,
    pairedWith: null,
    available: true,
  },
  [ROLES.INCUBATOR]: {
    ...ROLE_INFO[ROLES.INCUBATOR],
    copies: COPIES.ONE,
    selectable: true,
    pairedWith: null,
    available: true,
  },
  [ROLES.CIVILIAN]: {
    ...ROLE_INFO[ROLES.CIVILIAN],
    copies: COPIES.ANY,
    selectable: false,
    pairedWith: null,
    available: true,
  },
  [ROLES.TINFOIL_HATTER]: {
    ...ROLE_INFO[ROLES.TINFOIL_HATTER],
    copies: COPIES.ONE,
    selectable: true,
    pairedWith: null,
    available: true,
  },
  [ROLES.CONSPIRACY_THEORIST]: {
    ...ROLE_INFO[ROLES.CONSPIRACY_THEORIST],
    copies: COPIES.ONE_OR_MORE,
    selectable: true,
    pairedWith: null,
    available: true,
  },
  [ROLES.DOCTOR]: {
    ...ROLE_INFO[ROLES.DOCTOR],
    copies: COPIES.ONE,
    selectable: true,
    pairedWith: null,
    available: true,
  },
  [ROLES.TWINS]: {
    ...ROLE_INFO[ROLES.TWINS],
    copies: COPIES.PAIR,
    selectable: true,
    pairedWith: null,
    available: true,
  },
  [ROLES.HUNTER]: {
    ...ROLE_INFO[ROLES.HUNTER],
    copies: COPIES.ONE,
    selectable: true,
    pairedWith: null,
    available: true,
  },
  [ROLES.RADIO_OPERATOR]: {
    ...ROLE_INFO[ROLES.RADIO_OPERATOR],
    copies: COPIES.ONE_OR_MORE,
    selectable: true,
    pairedWith: ROLES.HIVE_MIND,
    available: true,
  },
});

/**
 * Recommended role setups by lobby size. Rulebook "Presets and copies per
 * role". Players without a listed role are Civilians.
 */
export const PRESETS = Object.freeze([
  {
    minPlayers: 5,
    maxPlayers: 6,
    roles: {
      [ROLES.DOCTOR]: 1,
      [ROLES.CONSPIRACY_THEORIST]: 1,
      [ROLES.JAMMER]: 1,
    },
  },
  {
    minPlayers: 7,
    maxPlayers: 8,
    roles: {
      [ROLES.TINFOIL_HATTER]: 1,
      [ROLES.CONSPIRACY_THEORIST]: 1,
      [ROLES.DOCTOR]: 1,
      [ROLES.HUNTER]: 1,
      [ROLES.JAMMER]: 1,
      [ROLES.INCUBATOR]: 1,
    },
  },
  {
    minPlayers: 9,
    maxPlayers: 11,
    roles: {
      [ROLES.TINFOIL_HATTER]: 1,
      [ROLES.CONSPIRACY_THEORIST]: 1,
      [ROLES.DOCTOR]: 1,
      [ROLES.HUNTER]: 1,
      [ROLES.TWINS]: 1,
      [ROLES.JAMMER]: 1,
      [ROLES.INCUBATOR]: 1,
      [ROLES.HYPNOTIST]: 1,
    },
  },
  {
    minPlayers: 12,
    maxPlayers: 15,
    roles: {
      [ROLES.TINFOIL_HATTER]: 1,
      [ROLES.CONSPIRACY_THEORIST]: 1,
      [ROLES.DOCTOR]: 1,
      [ROLES.HUNTER]: 1,
      [ROLES.TWINS]: 1,
      [ROLES.RADIO_OPERATOR]: 1,
      [ROLES.JAMMER]: 1,
      [ROLES.INCUBATOR]: 1,
      [ROLES.HYPNOTIST]: 1,
      [ROLES.HIVE_MIND]: 1,
    },
  },
  {
    minPlayers: 16,
    maxPlayers: 20,
    roles: {
      [ROLES.TINFOIL_HATTER]: 1,
      [ROLES.CONSPIRACY_THEORIST]: 2,
      [ROLES.DOCTOR]: 1,
      [ROLES.HUNTER]: 1,
      [ROLES.TWINS]: 1,
      [ROLES.RADIO_OPERATOR]: 2,
      [ROLES.JAMMER]: 1,
      [ROLES.INCUBATOR]: 1,
      [ROLES.HYPNOTIST]: 1,
      [ROLES.HIVE_MIND]: 1,
    },
  },
]);

/**
 * @param {string} roleId Role id.
 * @returns {RoleInfo|undefined} The role, if it exists.
 */
export function getRole(roleId) {
  return ROLE_CATALOG[roleId];
}

/**
 * @param {string} roleId Role id.
 * @returns {number} Players one copy of the role takes.
 */
export function playersPerCopy(roleId) {
  return getRole(roleId)?.copies === COPIES.PAIR
    ? PLAYERS_PER_PAIR
    : PLAYERS_PER_COPY;
}

/** @returns {RoleInfo[]} Roles the host can pick, in catalog order. */
export function selectableRoles() {
  return Object.values(ROLE_CATALOG).filter((role) => role.selectable);
}
