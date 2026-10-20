/**
 * @file Win checks. Rulebook "Teams and win conditions": checks happen
 * after each vote. A vote that catches the Head beats an alien majority in
 * the same round. Aliens win with a majority of all players, or when the
 * round limit is reached with the Head still free. Pure.
 * @author Kevin Tran
 * @version 1.0
 */

import {
  OUTCOME_REASONS,
  TEAMS,
  VOTE_RESULTS,
} from '../../../shared/game.js';

/**
 * @param {object} game Game.
 * @returns {number} Players on the alien team, the Head included.
 */
export function countAliens(game) {
  return game.order
    .filter((id) => game.players[id].team === TEAMS.ALIENS).length;
}

/**
 * Checks for a winner after a vote.
 *
 * @param {object} game Game after the vote's effects.
 * @param {{ kind: string }} result The vote result.
 * @returns {{ winner: string, reason: string }|null} The outcome, or null
 *   when the game goes on.
 */
export function checkWinAfterVote(game, result) {
  if (result.kind === VOTE_RESULTS.CAUGHT) {
    return { winner: TEAMS.HUMANS, reason: OUTCOME_REASONS.VOTE };
  }
  if (countAliens(game) >= game.settings.alienWinCount) {
    return { winner: TEAMS.ALIENS, reason: OUTCOME_REASONS.MAJORITY };
  }
  if (game.round >= game.settings.roundLimit) {
    return { winner: TEAMS.ALIENS, reason: OUTCOME_REASONS.ROUND_LIMIT };
  }
  return null;
}
