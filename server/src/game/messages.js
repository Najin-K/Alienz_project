/**
 * @file Player-facing text the game sends: private dawn notices, public
 * vote results, and the game-over line. Wording follows the rulebook where
 * it gives exact words ("Voting": "[Name] is not the Head Alien") and the
 * wording agreed with Kevin otherwise (Rule Question 15).
 * @author Kevin Tran
 * @version 1.0
 */

import { OUTCOME_REASONS, VOTE_RESULTS } from '../../../shared/game.js';

/** Kinds of private dawn notice (rulebook "Private notifications"). */
export const NOTICE_KINDS = Object.freeze({
  ABDUCTED: 'abducted',
});

/**
 * Notice for a player abducted tonight: told how it happened and their
 * new alien role ("Conversion": "told how it happened").
 *
 * @param {string} roleName New alien role's name.
 * @returns {{ kind: string, text: string }} The notice.
 */
export function abductedNotice(roleName) {
  return {
    kind: NOTICE_KINDS.ABDUCTED,
    text: 'You were abducted. You are now on the alien team as a '
      + `${roleName}. Play for the alien win.`,
  };
}

/**
 * Public text for a vote result.
 *
 * @param {string} kind VOTE_RESULTS value.
 * @param {string} name Voted player's name (unused for no majority).
 * @returns {string} The announcement.
 */
export function voteResultText(kind, name) {
  if (kind === VOTE_RESULTS.CAUGHT) {
    return `${name} is the Head Alien. Humans win.`;
  }
  if (kind === VOTE_RESULTS.MISS) {
    return `${name} is not the Head Alien.`;
  }
  return 'Nobody reached the threshold. Nothing happens.';
}

/**
 * Public text for how the game ended.
 *
 * @param {string} reason OUTCOME_REASONS value.
 * @param {string} headName The Head's name; only used when a vote caught
 *   them, the one ending that reveals the Head.
 * @returns {string} The line.
 */
export function outcomeText(reason, headName) {
  if (reason === OUTCOME_REASONS.VOTE) {
    return `${headName} is the Head Alien. Humans win.`;
  }
  if (reason === OUTCOME_REASONS.MAJORITY) {
    return 'The aliens are the majority. Aliens win.';
  }
  return 'The mothership arrives: the Head Alien is still free after the '
    + 'last round. Aliens win.';
}
