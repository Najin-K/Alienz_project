/**
 * @file Player-facing role info: role ids, names, teams, and the one-line
 * summary a player sees on their role card. The server reads it through
 * server/src/game/roles.js and sends each player their own role's text.
 *
 * This is display text. The rulebook (Alienz Master Rules: "Head Alien",
 * "Alien roles", "Human roles") is the source of truth; when it changes,
 * update this file to match.
 * 
 * @version 1.0
 */

import { TEAMS } from './game.js';

/** Role ids. */
export const ROLES = Object.freeze({
  HEAD_ALIEN: 'headAlien',
  REGULAR_ALIEN: 'regularAlien',
  CIVILIAN: 'civilian',
});

/**
 * @typedef {object} RoleText
 * @property {string} id Role id.
 * @property {string} name Display name.
 * @property {string} team TEAMS value.
 * @property {string} summary One-line description for players.
 */

/** @type {Readonly<Record<string, RoleText>>} */
export const ROLE_INFO = Object.freeze({
  [ROLES.HEAD_ALIEN]: {
    id: ROLES.HEAD_ALIEN,
    name: 'Head Alien',
    team: TEAMS.ALIENS,
    summary: 'The original alien. On abduction nights you may turn humans '
      + 'into aliens. Humans win if they catch you.',
  },
  [ROLES.REGULAR_ALIEN]: {
    id: ROLES.REGULAR_ALIEN,
    name: 'Regular Alien',
    team: TEAMS.ALIENS,
    summary: 'An alien with no ability. Help the aliens take the majority.',
  },
  [ROLES.CIVILIAN]: {
    id: ROLES.CIVILIAN,
    name: 'Civilian',
    team: TEAMS.HUMANS,
    summary: 'A human with no ability. Find the Head Alien.',
  },
});
