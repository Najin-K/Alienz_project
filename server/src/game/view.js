/**
 * @file getPlayerView: the only way game data reaches a client. It builds
 * what one player may see and nothing else (CLAUDE.md section 5, "Never
 * leak hidden info"). Other players' roles, teams, night actions, and
 * ballots never appear. Allowed exceptions, both from the rulebook:
 * - The Head sees every alien ("Head Alien").
 * - When a vote catches the Head, everyone learns who it was ("Voting").
 * Vote results and the game's ending are public. Pure: no I/O.
 * @author Kevin Tran
 * @version 1.0
 */

import { OUTCOME_REASONS, PHASES } from '../../../shared/game.js';
import { getNightPrompt, isInGame } from './engine.js';
import { outcomeText, voteResultText } from './messages.js';
import { getRole } from './roles.js';

/**
 * @param {string} roleId Role id.
 * @returns {{ id: string, name: string, team: string, summary: string }}
 *   Public facts about a role (not about who holds it).
 */
function describeRole(roleId) {
  const { id, name, team, summary } = getRole(roleId);
  return { id, name, team, summary };
}

/**
 * @param {number|null} deadline Epoch ms, or null.
 * @param {number} now Current time (epoch ms).
 * @returns {number|null} Milliseconds left, never negative.
 */
function remaining(deadline, now) {
  return deadline === null ? null : Math.max(0, deadline - now);
}

/**
 * Builds one player's view of the game.
 *
 * @param {import('./engine.js').Game} game The game.
 * @param {{ hostId: string, players: { id: string, name: string,
 *   connected: boolean, isBot?: boolean }[] }} room Room the game is in,
 *   for names and connection status.
 * @param {string} playerId The viewer.
 * @param {number} now Current time (epoch ms).
 * @returns {object|null} The view, or null if the viewer is not in the
 *   game.
 */
export function getPlayerView(game, room, playerId, now) {
  if (!isInGame(game, playerId)) {
    return null;
  }
  const self = game.players[playerId];
  const lobbyPlayer = (id) => room.players.find((player) => player.id === id);
  // Names from the start of the game, so they still show after a player
  // leaves the room.
  const nameOf = (id) => game.names?.[id] ?? lobbyPlayer(id)?.name ?? '';
  const isHost = room.hostId === playerId;

  const view = {
    gameId: game.id,
    phase: game.phase,
    round: game.round,
    remainingMs: remaining(game.deadline, now),
    players: game.order.map((id) => ({
      id,
      name: nameOf(id),
      isHost: id === room.hostId,
      connected: Boolean(lobbyPlayer(id)?.connected),
      isBot: Boolean(lobbyPlayer(id)?.isBot),
      cleared: game.players[id].cleared,
    })),
    me: {
      id: playerId,
      isHost,
      isHead: self.isHead,
      team: self.team,
      role: describeRole(self.role),
    },
    headIntel: null,
    lastResult: game.lastResult
      ? {
        kind: game.lastResult.kind,
        round: game.lastResult.round,
        text: voteResultText(
          game.lastResult.kind,
          nameOf(game.lastResult.targetId),
        ),
      }
      : null,
    night: null,
    dawn: null,
    vote: null,
    over: null,
  };

  if (self.isHead) {
    view.headIntel = game.order
      .filter((id) => id !== playerId && game.players[id].team === self.team)
      .map((id) => ({ id, name: nameOf(id) }));
  }

  if (game.phase === PHASES.NIGHT) {
    const prompt = getNightPrompt(game, playerId);
    view.night = {
      prompt: {
        kind: prompt.kind,
        maxTargets: prompt.maxTargets,
        targets: prompt.targetIds.map((id) => ({ id, name: nameOf(id) })),
      },
      submitted: game.night.actions[playerId] ?? null,
    };
  } else if (game.phase === PHASES.DAWN) {
    view.dawn = { notices: game.dawn.notices[playerId] ?? [] };
  } else if (game.phase === PHASES.VOTE) {
    const ballots = game.vote.ballots;
    view.vote = {
      myBallot: ballots[playerId] ?? null,
      ballotsIn: game.order.filter((id) => ballots[id]).length,
      total: game.order.length,
      threshold: game.settings.voteThreshold,
      lockRemainingMs: remaining(game.vote.lockDeadline, now),
      canClose: isHost,
    };
  } else if (game.phase === PHASES.OVER) {
    const { winner, reason, headId } = game.outcome;
    // Only a vote that catches the Head names them; other endings keep
    // every role secret (Rule Question 16).
    const revealHead = reason === OUTCOME_REASONS.VOTE;
    view.over = {
      winner,
      reason,
      text: outcomeText(reason, revealHead ? nameOf(headId) : ''),
      head: revealHead ? { id: headId, name: nameOf(headId) } : null,
      // Players win or lose with their team at the end ("Teams can
      // change").
      youWin: self.team === winner,
    };
  }

  return view;
}
