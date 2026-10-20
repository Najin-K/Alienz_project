/**
 * @file Phase order and lengths. Rulebook "Round structure": every round
 * runs Night, Dawn, Day, then Vote; every phase has a length except the
 * vote, which has no timer.
 * @author Kevin Tran
 * @version 1.0
 */

import { PHASES } from '../../../shared/game.js';
import {
  DAWN_SECONDS,
  DISCUSSION_SECONDS,
  NIGHT_SECONDS,
} from './constants.js';

/** Phase that follows each phase within the round loop. */
const NEXT_PHASE = Object.freeze({
  [PHASES.NIGHT]: PHASES.DAWN,
  [PHASES.DAWN]: PHASES.DAY,
  [PHASES.DAY]: PHASES.VOTE,
  [PHASES.VOTE]: PHASES.NIGHT,
});

/** Lengths of the timed phases, in seconds. */
export const DEFAULT_PHASE_SECONDS = Object.freeze({
  [PHASES.NIGHT]: NIGHT_SECONDS,
  [PHASES.DAWN]: DAWN_SECONDS,
  [PHASES.DAY]: DISCUSSION_SECONDS,
});

/**
 * @param {string} phase A PHASES value inside the round loop.
 * @returns {string} The phase after it.
 */
export function nextPhase(phase) {
  return NEXT_PHASE[phase];
}

/**
 * @param {string} phase A PHASES value.
 * @returns {boolean} True for phases that end on a timer.
 */
export function isTimedPhase(phase) {
  return phase in DEFAULT_PHASE_SECONDS;
}
