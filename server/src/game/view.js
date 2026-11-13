/**
 * @file getPlayerView: the only way game data reaches a client. It builds
 * what one player may see and nothing else (CLAUDE.md section 5, "Never
 * leak hidden info"). Other players' roles, teams, night actions, and
 * ballots never appear. Allowed exceptions, all from the rulebook:
 * - The Head sees every alien and their role ("Head Alien").
 * - Twins see each other ("Twins").
 * - When a vote catches the Head, everyone learns who it was ("Voting").
 * - When the Head is kicked or leaves, every remaining player's role and
 *   team is revealed ("Lobby, disconnects, and joining").
 * Vote results, players kicked or leaving, and the game's ending are
 * public. Pure: no I/O.
 *
 * @version 1.0
 */

import { OUTCOME_REASONS, PHASES } from "../../../shared/game.js";
import { getNightPrompt, isInGame } from "./engine.js";
import {
  departureText,
  outcomeText,
  renderNotice,
  voteResultText,
} from "./messages.js";
import { ROLES, getRole } from "./roles.js";

/**
 * Endings that name the Head publicly: a vote caught them ("Voting"), the
 * Hunter's trap fired ("Hunter": the Head is revealed), or the Head was
 * kicked or left ("Lobby, disconnects, and joining"). Other endings keep
 * every role secret (Rule Question 16).
 */
const REVEALS_HEAD = Object.freeze([
  OUTCOME_REASONS.VOTE,
  OUTCOME_REASONS.TRAP,
  OUTCOME_REASONS.HEAD_LEFT,
]);

/**
 * How long a "kicked" or "left" announcement stays up: the phase it
 * happened in, plus this many phases after it.
 */
const ANNOUNCEMENT_EXTRA_PHASES = 1;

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
 *   game (never was, or was kicked or left: they wait in the lobby).
 */
export function getPlayerView(game, room, playerId, now) {
  if (!isInGame(game, playerId)) {
    return null;
  }
  const self = game.players[playerId];
  const lobbyPlayer = (id) => room.players.find((player) => player.id === id);
  // Names from the start of the game, so a removed player's still shows.
  const nameOf = (id) => game.names?.[id] ?? lobbyPlayer(id)?.name ?? "";
  const isHost = room.hostId === playerId;

  const view = {
    gameId: game.id,
    phase: game.phase,
    round: game.round,
    remainingMs: remaining(game.deadline, now),
    roleList: game.roleList.map(({ roleId, copies }) => ({
      ...describeRole(roleId),
      copies,
    })),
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
      // A converted twin loses the connection until cured ("Twins"). A
      // twin who was kicked or left is shown as gone.
      twin:
        self.twinId && self.role === ROLES.TWINS
          ? {
              id: self.twinId,
              name: nameOf(self.twinId),
              left: !isInGame(game, self.twinId),
            }
          : null,
      // The carrier sees a countdown ("Incubator").
      egg: self.egg
        ? {
            hatchRound: self.egg.hatchRound,
            nightsLeft: self.egg.hatchRound - game.round,
          }
        : null,
      hypnotized: Boolean(self.hypnotizedBy),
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
    // Players kicked or who left, in this phase or the one before.
    announcements: (game.departures ?? [])
      .filter(
        (departure) =>
          game.phaseSeq - departure.phaseSeq <= ANNOUNCEMENT_EXTRA_PHASES,
      )
      .map((departure) => ({
        kind: departure.kind,
        text: departureText(departure.kind, nameOf(departure.playerId)),
      })),
    night: null,
    dawn: null,
    vote: null,
    over: null,
  };

  if (self.isHead) {
    view.headIntel = game.order
      .filter((id) => id !== playerId && game.players[id].team === self.team)
      .map((id) => ({
        id,
        name: nameOf(id),
        role: describeRole(game.players[id].role),
      }));
  }

  if (game.phase === PHASES.NIGHT) {
    const prompt = getNightPrompt(game, playerId);
    view.night = {
      prompt: {
        kind: prompt.kind,
        maxTargets: prompt.maxTargets,
        targets: prompt.targetIds.map((id) => ({ id, name: nameOf(id) })),
        // The Head's choices for a new alien's role ("Conversion").
        roleOptions: prompt.roleOptions
          ? prompt.roleOptions.map((roleId) => ({
              id: roleId,
              name: getRole(roleId).name,
            }))
          : null,
        charLimit: prompt.charLimit ?? null,
        exactTargets: prompt.exactTargets ?? null,
      },
      submitted: game.night.actions[playerId] ?? null,
    };
  } else if (game.phase === PHASES.DAWN) {
    view.dawn = {
      notices: (game.dawn.notices[playerId] ?? []).map((notice) => ({
        kind: notice.kind,
        text: renderNotice(notice, nameOf),
      })),
    };
  } else if (game.phase === PHASES.VOTE) {
    const ballots = game.vote.ballots;
    view.vote = {
      // A hypnotized player's ballot copies the Hypnotist's; showing it
      // would reveal how the Hypnotist voted, so it stays hidden.
      myBallot: self.hypnotizedBy ? null : (ballots[playerId] ?? null),
      canVote: !self.hypnotizedBy,
      ballotsIn: game.order.filter((id) => ballots[id]).length,
      total: game.order.length,
      threshold: game.settings.voteThreshold,
      lockRemainingMs: remaining(game.vote.lockDeadline, now),
      canClose: isHost,
    };
  } else if (game.phase === PHASES.OVER) {
    const { winner, reason, headId } = game.outcome;
    const revealHead = REVEALS_HEAD.includes(reason);
    const headLeft = reason === OUTCOME_REASONS.HEAD_LEFT;
    view.over = {
      winner,
      reason,
      text: outcomeText(reason, revealHead ? nameOf(headId) : ""),
      head: revealHead ? { id: headId, name: nameOf(headId) } : null,
      // Players win or lose with their team at the end ("Teams can
      // change"). When the Head left, nobody wins or loses.
      youWin: headLeft ? null : self.team === winner,
      // Every remaining player's role and team, only when the Head left.
      players: headLeft
        ? game.order.map((id) => ({
            id,
            name: nameOf(id),
            role: describeRole(game.players[id].role),
            team: game.players[id].team,
          }))
        : null,
    };
  }

  return view;
}
