/**
 * @file Lobby state and actions: the live lobby (players, role setup,
 * start check) plus create, join, leave, and the host's role and start
 * actions. Builds on the shared connection from useSocket.js.
 *
 * @version 1.0
 */

import { useEffect, useState } from "react";
import { CLIENT_EVENTS, SERVER_EVENTS } from "../../../shared/events.js";
import { LOBBY_ERRORS } from "../../../shared/lobby.js";
import { endSession, request, startSession, useSocket } from "./useSocket.js";

/**
 * Lobby state for the current player. Call once, near the top of the app.
 *
 * @returns {object} Connection state from useSocket, plus `lobby` (the
 *   public lobby for this player's room, or null) and the actions. Each
 *   action resolves to the server's { ok, error } reply.
 */
export function useLobby() {
  const connection = useSocket();
  const { socket, roomCode } = connection;
  const [lobby, setLobby] = useState(null);

  useEffect(() => {
    socket.on(SERVER_EVENTS.LOBBY_UPDATE, setLobby);
    return () => {
      socket.off(SERVER_EVENTS.LOBBY_UPDATE, setLobby);
    };
  }, [socket]);

  /** @param {string} name Display name. */
  async function createRoom(name) {
    const reply = await request(CLIENT_EVENTS.ROOM_CREATE, { name });
    if (reply.ok) {
      startSession(reply);
    }
    return reply;
  }

  /**
   * @param {string} code Room code.
   * @param {string} name Display name.
   * @param {boolean} [spectate] Join as a spectator (also works while a
   *   game is running).
   */
  async function joinRoom(code, name, spectate = false) {
    const reply = await request(CLIENT_EVENTS.ROOM_JOIN, {
      roomCode: code,
      name,
      spectate,
    });
    if (reply.ok) {
      startSession(reply);
    }
    return reply;
  }

  async function leaveRoom() {
    const reply = await request(CLIENT_EVENTS.ROOM_LEAVE);
    if (!reply.ok && reply.error !== LOBBY_ERRORS.NOT_IN_ROOM) {
      return reply;
    }
    endSession();
    setLobby(null);
    return { ok: true };
  }

  /**
   * Host only: replace the role setup.
   *
   * @param {Record<string, number>} roles Copies by role id.
   */
  function setRoles(roles) {
    return request(CLIENT_EVENTS.ROLES_SET, { roles });
  }

  /** Host only: start the game. */
  function startGame() {
    return request(CLIENT_EVENTS.GAME_START);
  }

  /**
   * In the lobby, anyone but the host: watch the next game, or play.
   *
   * @param {boolean} spectate True to watch, false to play.
   */
  function setSpectating(spectate) {
    return request(CLIENT_EVENTS.ROOM_SPECTATE, { spectate });
  }

  return {
    ...connection,
    lobby: lobby && lobby.roomCode === roomCode ? lobby : null,
    createRoom,
    joinRoom,
    leaveRoom,
    setRoles,
    startGame,
    setSpectating,
  };

}
