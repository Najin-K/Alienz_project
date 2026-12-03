/**
 * @file getSpectatorView: what a spectator sees. Spectators are in the room
 * but not in the game (Kevin, 2026-12-01: not a rulebook role; they are
 * never dealt in and never count as players). They see everything: every
 * player's role and team, night actions as they are chosen, what each
 * action did (the night log), every player's private dawn notices, and
 * every ballot. This view must only ever go to spectators' sockets; the
 * runner picks it for room members marked as spectators who are not in
 * the game. Pure: no I/O.
 *
 * @version 1.0
 */

import { NIGHT_ACTIONS, PHASES } from "../../../shared/game.js";
import { getNightPrompt, isInGame } from "./engine.js";
import {
  departureText,
  outcomeText,
  renderNotice,
  voteResultText,
} from "./messages.js";
import { renderLogEntry, renderPlannedAction } from "./nightLog.js";
import { getRole } from "./roles.js";

/** How long a kick or leave stays up, as in getPlayerView. */
const ANNOUNCEMENT_EXTRA_PHASES = 1;
const ABSTAIN_TEXT = "Abstain";
const NO_BALLOT_TEXT = "No ballot yet";
const NOT_CHOSEN_TEXT = "Hasn't chosen yet.";

/**
 * @param {string} roleId Role id.
 * @returns {{ id: string, name: string, team: string }} Role facts.
 */
function describeRole(roleId) {
  const { id, name, team } = getRole(roleId);
  return { id, name, team };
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
 * @param {object|undefined} ballot { targetId } or { abstain: true }.
 * @param {(id: string) => string} nameOf Name lookup.
 * @returns {string} Who the ballot names.
 */
function ballotText(ballot, nameOf) {
  if (!ballot) {
    return NO_BALLOT_TEXT;
  }
  return ballot.abstain ? ABSTAIN_TEXT : nameOf(ballot.targetId);
}

/**
 * Votes per named player, most first; Abstain and missing ballots left out.
 *
 * @param {Record<string, object>} ballots Ballots by voter.
 * @param {(id: string) => string} nameOf Name lookup.
 * @returns {{ id: string, name: string, count: number }[]} The tally.
 */
function tally(ballots, nameOf) {
  const counts = new Map();
  for (const ballot of Object.values(ballots)) {
    if (ballot?.targetId) {
      counts.set(ballot.targetId, (counts.get(ballot.targetId) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([id, count]) => ({ id, name: nameOf(id), count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Builds a spectator's view of the game.
 *
 * @param {import('./engine.js').Game} game The game.
 * @param {{ hostId: string, members: { id: string, name: string,
 *   connected: boolean, isBot?: boolean }[] }} room Room the game is in.
 * @param {string} spectatorId The spectator's player id.
 * @param {number} now Current time (epoch ms).
 * @returns {object} The view.
 */
export function getSpectatorView(game, room, spectatorId, now) {
  // The host may watch and keeps running the game (rulebook "Setup";
  // Kevin, 2026-12-02).
  const isHost = spectatorId === room.hostId;
  const lobbyPlayer = (id) => room.members.find((player) => player.id === id);
  const nameOf = (id) => game.names?.[id] ?? lobbyPlayer(id)?.name ?? "";
  const departures = game.departures ?? [];
  const departureOf = (id) =>
    departures.find((departure) => departure.playerId === id) ?? null;

  // Everyone dealt in: players still in, in lobby order, then those who
  // left. (game.players is keyed in dealing order, not lobby order.)
  const seats = [
    ...game.order,
    ...Object.keys(game.players).filter((id) => !isInGame(game, id)),
  ];
  const players = seats.map((id) => {
    const player = game.players[id];
    return {
      id,
      name: nameOf(id),
      isHost: id === room.hostId,
      connected: Boolean(lobbyPlayer(id)?.connected),
      isBot: Boolean(lobbyPlayer(id)?.isBot),
      inGame: isInGame(game, id),
      departed: departureOf(id)?.kind ?? null,
      isHead: player.isHead,
      team: player.team,
      role: describeRole(player.role),
      cleared: player.cleared,
      egg: player.egg
        ? { nightsLeft: player.egg.hatchRound - game.round }
        : null,
      hypnotized: Boolean(player.hypnotizedBy),
    };
  });

  const view = {
    spectator: true,
    gameId: game.id,
    phase: game.phase,
    round: game.round,
    remainingMs: remaining(game.deadline, now),
    roleList: game.roleList.map(({ roleId, copies }) => {
      const { id, name, team, summary } = getRole(roleId);
      return { id, name, team, summary, copies };
    }),
    // Only the fields the app needs to treat this as the viewer's own
    // view; a spectator has no seat, role, or team. isHost turns on the
    // host's controls (Players, Close vote, Play again).
    me: { id: spectatorId, isHost },
    players,
    lastResult: game.lastResult
      ? {
          kind: game.lastResult.kind,
          text: voteResultText(
            game.lastResult.kind,
            nameOf(game.lastResult.targetId),
          ),
        }
      : null,
    announcements: departures
      .filter(
        (departure) =>
          game.phaseSeq - departure.phaseSeq <= ANNOUNCEMENT_EXTRA_PHASES,
      )
      .map((departure) => ({
        kind: departure.kind,
        text: departureText(departure.kind, nameOf(departure.playerId)),
      })),
    // Newest round first.
    history: [...(game.history ?? [])].reverse().map((entry) => ({
      round: entry.round,
      log: entry.log.map((logged) => renderLogEntry(logged, nameOf)),
      notices: Object.entries(entry.notices)
        .filter(([, list]) => list.length > 0)
        .map(([id, list]) => ({
          id,
          name: nameOf(id),
          texts: list.map((notice) => renderNotice(notice, nameOf)),
        })),
      vote: entry.vote
        ? {
            text: voteResultText(
              entry.vote.result.kind,
              nameOf(entry.vote.result.targetId),
            ),
            // In seat order, not the order the ballots came in.
            ballots: seats
              .filter((id) => entry.vote.ballots[id])
              .map((id) => ({
                id,
                name: nameOf(id),
                text: ballotText(entry.vote.ballots[id], nameOf),
                hypnotized: entry.vote.hypnotizedIds.includes(id),
              })),
          }
        : null,
      departures: departures
        .filter((departure) => departure.round === entry.round)
        .map((departure) =>
          departureText(departure.kind, nameOf(departure.playerId)),
        ),
    })),
    night: null,
    vote: null,
    over: null,
  };

  if (game.phase === PHASES.NIGHT) {
    view.night = {
      plans: game.order.map((id) => {
        const action = game.night.actions[id];
        const prompt = getNightPrompt(game, id);
        return {
          id,
          name: nameOf(id),
          role: describeRole(game.players[id].role),
          // The fake button: nothing this player does tonight matters.
          idle: prompt?.kind === NIGHT_ACTIONS.FAKE,
          text: action ? renderPlannedAction(action, nameOf) : NOT_CHOSEN_TEXT,
          chosen: Boolean(action),
        };
      }),
    };
  } else if (game.phase === PHASES.VOTE) {
    const { ballots } = game.vote;
    view.vote = {
      ballots: game.order.map((id) => ({
        id,
        name: nameOf(id),
        text: ballotText(ballots[id], nameOf),
        hypnotized: Boolean(game.players[id].hypnotizedBy),
      })),
      tally: tally(ballots, nameOf),
      ballotsIn: game.order.filter((id) => ballots[id]).length,
      total: game.order.length,
      threshold: game.settings.voteThreshold,
      lockRemainingMs: remaining(game.vote.lockDeadline, now),
      canClose: isHost,
    };
  } else if (game.phase === PHASES.OVER) {
    const { winner, reason, headId } = game.outcome;
    view.over = {
      winner,
      reason,
      // Spectators already know who the Head is, so it is always named.
      text: outcomeText(reason, nameOf(headId)),
      head: { id: headId, name: nameOf(headId) },
    };
  }

  return view;
}
