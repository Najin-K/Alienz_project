/**
 * @file Game setup: the start check, dealing roles, and the per-game
 * numbers fixed at the start (vote threshold, alien majority, round limit,
 * abduction pace). Rulebook sections "Setup", "Voting", "Teams and win
 * conditions", "Conversion, curing, and role changes", and "Tunable
 * variables". Pure: no I/O, randomness passed in.
 * @author Kevin Tran
 * @version 1.0
 */

import { GAME_ERRORS, TEAMS } from '../../../shared/game.js';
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
} from './constants.js';
import { shuffle } from './random.js';
import { ROLES } from './roles.js';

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
 * Checks whether a game can start with this many players ("Setup").
 *
 * @param {number} playerCount Players in the lobby.
 * @returns {string|null} A GAME_ERRORS code, or null when ready.
 */
export function checkStart(playerCount) {
  if (playerCount < MIN_PLAYERS) {
    return GAME_ERRORS.TOO_FEW_PLAYERS;
  }
  if (playerCount > MAX_PLAYERS) {
    return GAME_ERRORS.TOO_MANY_PLAYERS;
  }
  return null;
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
  const abductionInterval = playerCount <= EVERY_OTHER_NIGHT_MAX_PLAYERS
    ? SMALL_LOBBY_ABDUCTION_INTERVAL
    : ABDUCTION_INTERVAL;
  const abductionsPerNight = playerCount >= TWO_ABDUCTIONS_MIN_PLAYERS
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
 */

/**
 * Deals roles: one random player is the Head Alien and everyone else is a
 * Civilian. Rulebook "Setup" (Dealing).
 *
 * @param {string[]} playerIds Players in the game.
 * @param {import('./random.js').RandomSource} random Random source.
 * @returns {Record<string, DealtPlayer>} Players by id.
 */
export function dealRoles(playerIds, random) {
  const [headId, ...others] = shuffle(playerIds, random);
  const players = {
    [headId]: { team: TEAMS.ALIENS, isHead: true, role: ROLES.HEAD_ALIEN },
  };
  for (const id of others) {
    players[id] = { team: TEAMS.HUMANS, isHead: false, role: ROLES.CIVILIAN };
  }
  return players;
}
