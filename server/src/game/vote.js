/**
 * @file Vote result. Rulebook "Voting": a vote needs more than half of all
 * players on one name (voteThreshold); landing on the Head catches them,
 * landing on anyone else is a harmless miss, and otherwise nothing
 * happens. Abstain counts as a ballot but for nobody. Pure.
 * @author Kevin Tran
 * @version 1.0
 */

import { VOTE_RESULTS } from '../../../shared/game.js';

/**
 * Counts the closed vote.
 *
 * @param {object} game Game whose vote has every ballot filled in.
 * @returns {{ kind: string, targetId: string|null }} The result.
 */
export function tallyVote(game) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const playerId of game.order) {
    const targetId = game.vote.ballots[playerId]?.targetId;
    if (targetId) {
      counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    }
  }
  const reached = [...counts]
    .filter(([, count]) => count >= game.settings.voteThreshold);
  // More than half can only land on one name; anything else is no result.
  if (reached.length !== 1) {
    return { kind: VOTE_RESULTS.NO_MAJORITY, targetId: null };
  }
  const [targetId] = reached[0];
  return {
    kind: game.players[targetId].isHead
      ? VOTE_RESULTS.CAUGHT
      : VOTE_RESULTS.MISS,
    targetId,
  };
}
