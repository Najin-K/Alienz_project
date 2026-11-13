/**
 * @file The player's view of the running game, exactly as the server sent
 * it, plus the actions a player can send. The client never decides
 * outcomes; it sends requests and shows the next view.
 *
 * @version 1.0
 */

import { useEffect, useState } from "react";
import {
  CLIENT_EVENTS,
  DEV_EVENTS,
  SERVER_EVENTS,
} from "../../../shared/events.js";
import { SESSION_STATUS, request, useSocket } from "./useSocket.js";

/**
 * Game view for the current player. Call once, near the top of the app.
 *
 * @returns {{ view: object|null, receivedAt: number,
 *   nightAction: Function, castVote: Function, abstain: Function,
 *   closeVote: Function, playAgain: Function, kick: Function,
 *   leaveGame: Function, dev: object }} The latest view (null outside a
 *   game, or after being kicked) with when it arrived, and the actions.
 *   Each action resolves to the server's { ok, error } reply.
 */
export function useGame() {
  const { socket, status, playerId } = useSocket();
  const [latest, setLatest] = useState({ view: null, receivedAt: 0 });

  useEffect(() => {
    const onView = (view) => {
      setLatest({ view, receivedAt: Date.now() });
    };
    socket.on(SERVER_EVENTS.GAME_VIEW, onView);
    return () => {
      socket.off(SERVER_EVENTS.GAME_VIEW, onView);
    };
  }, [socket]);

  // A view belongs to one seat. After leaving and joining or creating a
  // room, the old game's last view must not come back.
  const isMine =
    status === SESSION_STATUS.ACTIVE && latest.view?.me.id === playerId;

  return {
    view: isMine ? latest.view : null,
    receivedAt: latest.receivedAt,

    /**
     * @param {string} kind NIGHT_ACTIONS value.
     * @param {string[]} targetIds Chosen players; empty to skip.
     * @param {{ roleIds?: string[], text?: string }} [extra] The Head's
     *   role picks (one per target) or the Hive Mind's message.
     */
    nightAction: (kind, targetIds, extra = {}) =>
      request(CLIENT_EVENTS.NIGHT_ACTION, { kind, targetIds, ...extra }),

    /** @param {string} targetId Player voted for. */
    castVote: (targetId) => request(CLIENT_EVENTS.VOTE_CAST, { targetId }),

    abstain: () => request(CLIENT_EVENTS.VOTE_CAST, { abstain: true }),

    /** Host only. */
    closeVote: () => request(CLIENT_EVENTS.VOTE_CLOSE),

    /** Host only, after Game Over: back to the lobby, same room. */
    playAgain: () => request(CLIENT_EVENTS.GAME_PLAY_AGAIN),

    /**
     * Host only, during a game.
     *
     * @param {string} playerId Player to kick.
     */
    kick: (playerId) => request(CLIENT_EVENTS.GAME_KICK, { playerId }),

    /** Anyone but the host, during a game: works like being kicked. */
    leaveGame: () => request(CLIENT_EVENTS.GAME_LEAVE),

    /** Dev-only helpers; the server ignores them outside development. */
    dev: {
      addBots: () => request(DEV_EVENTS.ADD_BOTS),
      revealAll: () => request(DEV_EVENTS.REVEAL_ALL),
      endGame: () => request(DEV_EVENTS.END_GAME),
      /** Host only, in any phase but Game Over. */
      skipPhase: () => request(DEV_EVENTS.SKIP_PHASE),
    },
  };
}
