/**
 * @file Night rules: what each player may do tonight, checking a submitted
 * action, and resolving the night at its end. Rulebook sections "Night
 * resolution order" (the Head abducts), "Head Alien", and "Conversion,
 * curing, and role changes". Pure: the caller passes a copy.
 * @author Kevin Tran
 * @version 1.0
 */

import {
  GAME_ERRORS,
  NIGHT_ACTIONS,
  TEAMS,
} from '../../../shared/game.js';
import { abductedNotice } from './messages.js';
import { ROLES, getRole } from './roles.js';

const FIRST_NIGHT = 1;

/**
 * Abduction nights start with Night 1 and repeat every abductionInterval
 * nights ("Conversion": every other night at 5 to 6 players).
 *
 * @param {object} game Game.
 * @returns {boolean} True when the Head may abduct tonight.
 */
export function isAbductionNight(game) {
  return (game.round - FIRST_NIGHT) % game.settings.abductionInterval === 0;
}

/**
 * Players the Head may abduct: humans other than the Head (Glossary,
 * "Abduct"; Rule Question 3).
 *
 * @param {object} game Game.
 * @param {string} headId The Head's id.
 * @returns {string[]} Valid targets, in lobby order.
 */
export function abductionTargetIds(game, headId) {
  return game.order.filter((id) =>
    id !== headId && game.players[id].team === TEAMS.HUMANS);
}

/**
 * What a player can do tonight. On abduction nights the Head picks up to
 * abductionsPerNight humans. Everyone else, and the Head on other nights,
 * gets the fake button: it looks like a real action and does nothing
 * ("Round structure"; Rule Question 7).
 *
 * @param {object} game Game at Night.
 * @param {string} playerId Player id.
 * @returns {{ kind: string, targetIds: string[], maxTargets: number }}
 *   The prompt.
 */
export function getNightPrompt(game, playerId) {
  const { abductionsPerNight } = game.settings;
  if (game.players[playerId].isHead && isAbductionNight(game)) {
    return {
      kind: NIGHT_ACTIONS.ABDUCT,
      targetIds: abductionTargetIds(game, playerId),
      maxTargets: abductionsPerNight,
    };
  }
  return {
    kind: NIGHT_ACTIONS.FAKE,
    targetIds: game.order.filter((id) => id !== playerId),
    maxTargets: abductionsPerNight,
  };
}

/**
 * Checks a submitted night action against the player's prompt.
 *
 * @param {object} game Game at Night.
 * @param {string} playerId Acting player.
 * @param {object} action { kind, targetIds }.
 * @returns {{ action: object } | { error: string }} The cleaned action, or
 *   an error code.
 */
export function validateNightAction(game, playerId, action) {
  const prompt = getNightPrompt(game, playerId);
  if (action?.kind !== prompt.kind) {
    return { error: GAME_ERRORS.INVALID_ACTION };
  }
  const { targetIds } = action;
  const validTargets = Array.isArray(targetIds)
    && targetIds.length <= prompt.maxTargets
    && new Set(targetIds).size === targetIds.length
    && targetIds.every((id) => prompt.targetIds.includes(id));
  if (!validTargets) {
    return { error: GAME_ERRORS.INVALID_TARGET };
  }
  return { action: { kind: prompt.kind, targetIds: [...targetIds] } };
}

/**
 * Resolves the night that just ended and writes each player's private
 * dawn notices. Each human the Head abducted becomes a Regular Alien and
 * is told how it happened ("Conversion"). Changes the game in place; the
 * caller passes a copy.
 *
 * @param {object} game Game at the end of its Night.
 */
export function resolveNight(game) {
  /** @type {Record<string, object[]>} */
  const notices = {};
  const abduction = Object.values(game.night.actions)
    .find((action) => action.kind === NIGHT_ACTIONS.ABDUCT);
  for (const targetId of abduction?.targetIds ?? []) {
    const target = game.players[targetId];
    if (target.team !== TEAMS.HUMANS) {
      continue;
    }
    target.team = TEAMS.ALIENS;
    target.role = ROLES.REGULAR_ALIEN;
    notices[targetId] = [abductedNotice(getRole(ROLES.REGULAR_ALIEN).name)];
  }
  game.dawn = { notices };
}
