/**
 * @file Win checks. Rulebook "Teams and win conditions": checks happen
 * after each vote. A vote that catches the Head beats an alien majority in
 * the same round. Aliens win with a majority of all players, or when the
 * round limit is reached with the Head still free. Pure.
 *
 * @version 1.0
 */

import { OUTCOME_REASONS, TEAMS, VOTE_RESULTS } from "../../../shared/game.js";

/**
 * @param {object} game Game.
 * @returns {number} Players on the alien team, the Head included. Egg
 *   carriers still count as human (rulebook "Incubator").
 */
export function countAliens(game) {
  return game.order.filter((id) => game.players[id].team === TEAMS.ALIENS)
    .length;
}

/**
 * The alien-majority check. Runs after each vote, and right away when a
 * player is kicked or leaves ("Teams and win conditions").
 *
 * @param {object} game Game.
 * @returns {{ winner: string, reason: string }|null} The aliens' win, or
 *   null.
 */
export function checkAlienMajority(game) {
  return countAliens(game) >= game.settings.alienWinCount
    ? { winner: TEAMS.ALIENS, reason: OUTCOME_REASONS.MAJORITY }
    : null;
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
  const majority = checkAlienMajority(game);
  if (majority) {
    return majority;
  }
  if (game.round >= game.settings.roundLimit) {
    return { winner: TEAMS.ALIENS, reason: OUTCOME_REASONS.ROUND_LIMIT };
  }
  return null;
}
