/**
 * @file Game setup: checking the host's role choices, recommended presets,
 * dealing roles, and the per-game numbers fixed at the start (vote
 * threshold, alien majority, round limit, abduction pace). Rulebook
 * sections "Setup", "Presets and copies per role", "Voting", "Teams and
 * win conditions", "Conversion, curing, and role changes", and "Tunable
 * variables". Pure: no I/O, randomness passed in.
 *
 * @version 1.0
 */

import { GAME_ERRORS, TEAMS } from "../../../shared/game.js";
import {
  ABDUCTION_INTERVAL,
  ABDUCTIONS_PER_NIGHT,
  EVERY_OTHER_NIGHT_MAX_PLAYERS,
  LARGE_LOBBY_ABDUCTIONS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROUND_LIMIT_BUFFER,
  SMALL_LOBBY_ABDUCTION_INTERVAL,
  STARTING_ALIENS,
  TWO_ABDUCTIONS_MIN_PLAYERS,
} from "./constants.js";
import { shuffle } from "./random.js";
import { COPIES, PRESETS, ROLES, getRole, playersPerCopy } from "./roles.js";

/** @typedef {Record<string, number>} RoleSetup Copies by role id. */

/** Most copies of a "one" or "pair" role. "Copies per lobby". */
const MAX_SINGLE_COPIES = 1;
/** Players taken by the Head, who never holds a human role. */
const HEAD_COUNT = 1;
const HALF = 2;

/**
 * More than half of a group. Used for the vote threshold ("Voting") and
 * the alien majority ("Teams and win conditions").
 *
 * @param {number} count Group size.
 * @returns {number} Smallest number that is more than half.
 */
export function moreThanHalf(count) {
  return Math.floor(count / HALF) + 1;
}

/**
 * @typedef {object} SetupOptions
 * @property {boolean} [requireAvailable] Reject roles this build can't play
 *   yet (default true). Tests turn it off to check the rules alone.
 */

/**
 * Checks a role setup's shape and the rulebook's copy and pairing rules.
 * Does not check the lobby size; see checkStart.
 *
 * @param {unknown} setup Setup as sent by the host.
 * @param {SetupOptions} [options] Options.
 * @returns {string|null} A GAME_ERRORS code, or null when valid.
 */
export function validateRoleSetup(setup, { requireAvailable = true } = {}) {
  if (setup === null || typeof setup !== "object" || Array.isArray(setup)) {
    return GAME_ERRORS.ROLE_SETUP_INVALID;
  }
  for (const [roleId, copies] of Object.entries(setup)) {
    const role = getRole(roleId);
    if (!role || !role.selectable || !Number.isInteger(copies) || copies < 0) {
      return GAME_ERRORS.ROLE_SETUP_INVALID;
    }
    if (requireAvailable && copies > 0 && !role.available) {
      return GAME_ERRORS.ROLE_NOT_AVAILABLE;
    }
    const limited = role.copies === COPIES.ONE || role.copies === COPIES.PAIR;
    if (limited && copies > MAX_SINGLE_COPIES) {
      return GAME_ERRORS.ROLE_SETUP_INVALID;
    }
    if (copies > MAX_PLAYERS) {
      return GAME_ERRORS.ROLE_SETUP_INVALID;
    }
  }
  for (const [roleId, copies] of Object.entries(setup)) {
    const partner = getRole(roleId).pairedWith;
    if (copies > 0 && partner && !(setup[partner] > 0)) {
      return GAME_ERRORS.PAIRED_ROLES;
    }
  }
  return null;
}

/**
 * Drops roles with zero copies so setups compare cleanly.
 *
 * @param {RoleSetup} setup A valid setup.
 * @returns {RoleSetup} The same setup without zero entries.
 */
export function compactRoleSetup(setup) {
  return Object.fromEntries(
    Object.entries(setup).filter(([, copies]) => copies > 0),
  );
}

/** The Head is always in the game, exactly once ("Setup"). */
const HEAD_COPIES = 1;

/**
 * The game's public role list ("Setup": "The game's role list is
 * public"): the Head plus every picked role and its copies.
 *
 * @param {RoleSetup} setup A valid setup.
 * @returns {{ roleId: string, copies: number }[]} The list.
 */
export function publicRoleList(setup) {
  return [
    { roleId: ROLES.HEAD_ALIEN, copies: HEAD_COPIES },
    ...Object.entries(compactRoleSetup(setup)).map(([roleId, copies]) => ({
      roleId,
      copies,
    })),
  ];
}

/**
 * @param {RoleSetup} setup A valid setup.
 * @returns {number} Human players the setup's human roles need.
 */
export function humanSlotsNeeded(setup) {
  return Object.entries(setup)
    .filter(([roleId]) => getRole(roleId).team === TEAMS.HUMANS)
    .reduce(
      (total, [roleId, copies]) => total + copies * playersPerCopy(roleId),
      0,
    );
}

/**
 * Checks whether a game can start with this many players and this setup.
 *
 * @param {number} playerCount Players in the lobby.
 * @param {RoleSetup} setup Host's setup.
 * @param {SetupOptions} [options] Options.
 * @returns {string|null} A GAME_ERRORS code, or null when ready.
 */
export function checkStart(playerCount, setup, options) {
  if (playerCount < MIN_PLAYERS) {
    return GAME_ERRORS.TOO_FEW_PLAYERS;
  }
  if (playerCount > MAX_PLAYERS) {
    return GAME_ERRORS.TOO_MANY_PLAYERS;
  }
  const setupError = validateRoleSetup(setup, options);
  if (setupError) {
    return setupError;
  }
  // Everyone but the Head can hold a human role ("Setup", Dealing).
  if (humanSlotsNeeded(setup) > playerCount - HEAD_COUNT) {
    return GAME_ERRORS.TOO_MANY_ROLES;
  }
  return null;
}

/**
 * @param {number} playerCount Players in the lobby.
 * @returns {RoleSetup} The rulebook preset for that size ({} if none).
 */
export function getPreset(playerCount) {
  const preset = PRESETS.find(
    (entry) =>
      playerCount >= entry.minPlayers && playerCount <= entry.maxPlayers,
  );
  return preset ? { ...preset.roles } : {};
}

/**
 * The preset for a lobby size, limited to roles this build can play. A
 * paired role is dropped when its partner isn't available.
 *
 * @param {number} playerCount Players in the lobby.
 * @returns {RoleSetup} A setup the host can apply as-is.
 */
export function getAvailablePreset(playerCount) {
  const preset = Object.entries(getPreset(playerCount)).filter(
    ([roleId]) => getRole(roleId).available,
  );
  const kept = Object.fromEntries(preset);
  return Object.fromEntries(
    preset.filter(([roleId]) => {
      const partner = getRole(roleId).pairedWith;
      return !partner || kept[partner] > 0;
    }),
  );
}

/**
 * Numbers fixed for the whole game at the start (Rule Questions 17, 18).
 *
 * @param {number} playerCount Players in the game.
 * @returns {{ playerCount: number, voteThreshold: number,
 *   alienWinCount: number, abductionInterval: number,
 *   abductionsPerNight: number, roundLimit: number }} Settings.
 */
export function deriveSettings(playerCount) {
  const abductionInterval =
    playerCount <= EVERY_OTHER_NIGHT_MAX_PLAYERS
      ? SMALL_LOBBY_ABDUCTION_INTERVAL
      : ABDUCTION_INTERVAL;
  const abductionsPerNight =
    playerCount >= TWO_ABDUCTIONS_MIN_PLAYERS
      ? LARGE_LOBBY_ABDUCTIONS
      : ABDUCTIONS_PER_NIGHT;
  const alienWinCount = moreThanHalf(playerCount);

  // "The nights aliens need if every abduction lands": abduction nights
  // are Night 1, then every abductionInterval nights after it.
  let aliens = STARTING_ALIENS;
  let night = 0;
  while (aliens < alienWinCount) {
    night += 1;
    if ((night - 1) % abductionInterval === 0) {
      aliens += abductionsPerNight;
    }
  }

  return {
    playerCount,
    voteThreshold: moreThanHalf(playerCount),
    alienWinCount,
    abductionInterval,
    abductionsPerNight,
    roundLimit: night + ROUND_LIMIT_BUFFER,
  };
}

/**
 * @typedef {object} DealtPlayer
 * @property {string} team TEAMS value.
 * @property {boolean} isHead Whether this is the Head Alien.
 * @property {string} role Current role id.
 * @property {string|null} humanRole Human role to restore on a cure.
 * @property {string|null} twinId The other twin's id, if a twin.
 */

/**
 * Deals roles: one random Head, the enabled human roles to random other
 * players, Civilian for everyone else. Alien roles are never dealt; the
 * Head hands them out later. Rulebook "Setup" (Dealing).
 *
 * @param {string[]} playerIds Players in the game.
 * @param {RoleSetup} setup A setup that passed checkStart.
 * @param {import('./random.js').RandomSource} random Random source.
 * @returns {Record<string, DealtPlayer>} Players by id.
 */
export function dealRoles(playerIds, setup, random) {
  const [headId, ...others] = shuffle(playerIds, random);
  const players = {
    [headId]: {
      team: TEAMS.ALIENS,
      isHead: true,
      role: ROLES.HEAD_ALIEN,
      humanRole: null,
      twinId: null,
    },
  };

  const humans = shuffle(others, random);
  let next = 0;
  const dealHuman = (role, twinId = null) => {
    const id = humans[next];
    next += 1;
    players[id] = {
      team: TEAMS.HUMANS,
      isHead: false,
      role,
      humanRole: role,
      twinId,
    };
    return id;
  };

  for (const [roleId, copies] of Object.entries(setup)) {
    if (getRole(roleId).team !== TEAMS.HUMANS) {
      continue;
    }
    for (let copy = 0; copy < copies; copy += 1) {
      if (roleId === ROLES.TWINS) {
        const first = dealHuman(roleId);
        const second = dealHuman(roleId, first);
        players[first].twinId = second;
      } else {
        dealHuman(roleId);
      }
    }
  }
  while (next < humans.length) {
    dealHuman(ROLES.CIVILIAN);
  }
  return players;
}
