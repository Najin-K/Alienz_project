/**
 * @file Taking a player out of a game in progress, when the host kicks
 * them or they leave. Rulebook "Lobby, disconnects, and joining" (When a
 * player is kicked or leaves) and "Teams and win conditions" (the win
 * check runs right away). The removed player keeps their entry in
 * game.players so earlier references to them still work, but leaves
 * game.order, which is what every rule counts. Pure: the caller passes the
 * time and gets a new game back.
 *
 * @version 1.0
 */

import {
  GAME_ERRORS,
  OUTCOME_REASONS,
  PHASES,
  TEAMS,
} from "../../../shared/game.js";
import { enterPhase, isInGame, startLockIfReady } from "./engine.js";
import { ROLES } from "./roles.js";
import { moreThanHalf } from "./setup.js";
import { checkAlienMajority } from "./win.js";

/**
 * Drops the player's own night action and takes them out of everyone
 * else's picks, so those players can pick again before the Night ends.
 * The Head's role picks stay matched to their targets.
 *
 * @param {object} game Game to change in place.
 * @param {string} playerId Removed player.
 */
function dropFromNight(game, playerId) {
  if (game.phase !== PHASES.NIGHT) {
    return;
  }
  delete game.night.actions[playerId];
  for (const action of Object.values(game.night.actions)) {
    const keep = action.targetIds.map((id) => id !== playerId);
    if (keep.every(Boolean)) {
      continue;
    }
    action.targetIds = action.targetIds.filter((_, index) => keep[index]);
    if (action.roleIds) {
      action.roleIds = action.roleIds.filter((_, index) => keep[index]);
    }
  }
}

/**
 * Clears the player's ballot, every ballot naming them, and the copied
 * ballot of anyone they hypnotized. A hypnotized player then votes freely.
 *
 * @param {object} game Game to change in place.
 * @param {string} playerId Removed player.
 */
function dropFromVote(game, playerId) {
  const isVote = game.phase === PHASES.VOTE;
  for (const id of game.order) {
    if (game.players[id].hypnotizedBy === playerId) {
      game.players[id].hypnotizedBy = null;
      if (isVote) {
        delete game.vote.ballots[id];
      }
    }
  }
  if (!isVote) {
    return;
  }
  const { ballots } = game.vote;
  delete ballots[playerId];
  for (const [voterId, ballot] of Object.entries(ballots)) {
    if (ballot.targetId === playerId) {
      delete ballots[voterId];
    }
  }
}

/**
 * Ends the game at once.
 *
 * @param {object} game Game to change in place.
 * @param {{ winner: string|null, reason: string }} outcome How it ended.
 * @param {string} headId The Head's id.
 * @param {number} now Current time (epoch ms).
 */
function endGame(game, outcome, headId, now) {
  game.outcome = { ...outcome, headId };
  enterPhase(game, PHASES.OVER, now);
}

/**
 * Removes a player from a game in progress. Everyone still in the game is
 * told (game.departures). The vote threshold and alien majority are
 * counted again from the players left; the abduction pace and round limit
 * stay as they were at the start. Then the win check runs right away: the
 * Head leaving ends the game with nobody winning, and an alien majority
 * wins it for the aliens.
 *
 * @param {object} game Game.
 * @param {string} playerId Player to remove.
 * @param {string} kind DEPARTURE_KINDS value.
 * @param {number} now Current time (epoch ms).
 * @returns {{ game: object } | { error: string }} New game or an error
 *   code.
 */
export function removePlayer(game, playerId, kind, now) {
  if (game.phase === PHASES.OVER) {
    return { error: GAME_ERRORS.WRONG_PHASE };
  }
  if (!isInGame(game, playerId)) {
    return { error: GAME_ERRORS.NOT_IN_GAME };
  }
  const next = structuredClone(game);
  const removed = next.players[playerId];
  next.order = next.order.filter((id) => id !== playerId);
  next.offlineIds = next.offlineIds.filter((id) => id !== playerId);
  next.departures.push({
    playerId,
    kind,
    round: next.round,
    phaseSeq: next.phaseSeq,
  });

  if (removed.isHead) {
    endGame(
      next,
      { winner: null, reason: OUTCOME_REASONS.HEAD_LEFT },
      playerId,
      now,
    );
    return { game: next };
  }

  dropFromNight(next, playerId);
  dropFromVote(next, playerId);
  // Gone for the rest of the game, like a cured alien's role.
  if (removed.team === TEAMS.ALIENS && removed.role !== ROLES.REGULAR_ALIEN) {
    next.alienRolesGone.push(removed.role);
  }
  next.settings.voteThreshold = moreThanHalf(next.order.length);
  next.settings.alienWinCount = moreThanHalf(next.order.length);
  startLockIfReady(next, now);

  const majority = checkAlienMajority(next);
  if (majority) {
    endGame(
      next,
      majority,
      next.order.find((id) => next.players[id].isHead),
      now,
    );
  }
  return { game: next };
}
