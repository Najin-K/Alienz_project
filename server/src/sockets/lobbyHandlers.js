/**
 * @file Thin socket handlers for the lobby. Each one calls the lobby
 * service, answers through the Socket.IO acknowledgement, and broadcasts
 * the public lobby to the room. All decisions live in lobbyService.js.
 * Connection changes also go to the game runner, which records who is
 * offline and refreshes every player's game view.
 *
 * @version 1.0
 */

import { CLIENT_EVENTS, SOCKET_IO_EVENTS } from "../../../shared/events.js";
import { LOBBY_ERRORS } from "../../../shared/lobby.js";
import { broadcastLobby, withAck } from "./withAck.js";

/**
 * Registers lobby events on one socket.
 *
 * @param {import('socket.io').Server} io Socket.IO server.
 * @param {import('socket.io').Socket} socket The connected socket.
 * @param {object} services Services.
 * @param {ReturnType<
 *   typeof import('../lobby/lobbyService.js').createLobbyService>}
 *   services.lobbyService Lobby operations.
 * @param {ReturnType<
 *   typeof import('../runner/gameRunner.js').createGameRunner>}
 *   services.gameRunner Game runner.
 */
export function registerLobbyHandlers(
  io,
  socket,
  { lobbyService, gameRunner },
) {
  /**
   * Ties this socket to a player's session and Socket.IO room.
   *
   * @param {string} roomCode Room code.
   * @param {string} playerId The player's id.
   * @param {string} sessionToken The player's token.
   */
  function enterRoom(roomCode, playerId, sessionToken) {
    socket.data.sessionToken = sessionToken;
    socket.data.playerId = playerId;
    socket.data.roomCode = roomCode;
    socket.join(roomCode);
  }

  /** Unties this socket from its session and Socket.IO room. */
  function exitRoom() {
    if (socket.data.roomCode) {
      socket.leave(socket.data.roomCode);
    }
    socket.data.sessionToken = null;
    socket.data.playerId = null;
    socket.data.roomCode = null;
  }

  socket.on(
    CLIENT_EVENTS.ROOM_CREATE,
    withAck(CLIENT_EVENTS.ROOM_CREATE, async ({ name }, reply) => {
      if (socket.data.sessionToken) {
        reply({ ok: false, error: LOBBY_ERRORS.ALREADY_IN_ROOM });
        return;
      }
      const result = await lobbyService.createRoom({
        name,
        socketId: socket.id,
      });
      if (!result.ok) {
        reply(result);
        return;
      }
      enterRoom(result.room.code, result.playerId, result.sessionToken);
      reply({
        ok: true,
        roomCode: result.room.code,
        playerId: result.playerId,
        sessionToken: result.sessionToken,
      });
      broadcastLobby(io, lobbyService, result.room);
    }),
  );

  socket.on(
    CLIENT_EVENTS.ROOM_JOIN,
    withAck(
      CLIENT_EVENTS.ROOM_JOIN,
      async ({ roomCode, name, spectate }, reply) => {
        if (socket.data.sessionToken) {
          reply({ ok: false, error: LOBBY_ERRORS.ALREADY_IN_ROOM });
          return;
        }
        const result = await lobbyService.joinRoom({
          roomCode,
          name,
          socketId: socket.id,
          spectate,
        });
        if (!result.ok) {
          reply(result);
          return;
        }
        enterRoom(result.room.code, result.playerId, result.sessionToken);
        reply({
          ok: true,
          roomCode: result.room.code,
          playerId: result.playerId,
          sessionToken: result.sessionToken,
        });
        broadcastLobby(io, lobbyService, result.room);
        // A spectator joining a game in progress gets their view at once.
        if (result.room.game) {
          await gameRunner.syncPresence(result.room.code);
        }
      },
    ),
  );

  socket.on(
    CLIENT_EVENTS.ROOM_SPECTATE,
    withAck(CLIENT_EVENTS.ROOM_SPECTATE, async ({ spectate }, reply) => {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) {
        reply({ ok: false, error: LOBBY_ERRORS.NOT_IN_ROOM });
        return;
      }
      const result = await lobbyService.setSpectator({
        roomCode,
        playerId,
        spectate,
      });
      if (!result.ok) {
        reply(result);
        return;
      }
      reply({ ok: true });
      broadcastLobby(io, lobbyService, result.room);
    }),
  );

  socket.on(
    CLIENT_EVENTS.ROOM_LEAVE,

    withAck(CLIENT_EVENTS.ROOM_LEAVE, async (_payload, reply) => {
      const { sessionToken } = socket.data;
      if (!sessionToken) {
        reply({ ok: false, error: LOBBY_ERRORS.NOT_IN_ROOM });
        return;
      }
      const result = await lobbyService.leaveRoom({ sessionToken });
      if (!result.ok && result.error !== LOBBY_ERRORS.NOT_IN_ROOM) {
        reply(result);
        return;
      }
      exitRoom();
      reply(result.ok ? { ok: true } : result);
      if (result.room) {
        broadcastLobby(io, lobbyService, result.room);
      }
    }),
  );

  socket.on(
    CLIENT_EVENTS.SESSION_RESUME,
    withAck(CLIENT_EVENTS.SESSION_RESUME, async ({ sessionToken }, reply) => {
      const result = await lobbyService.resumeSession({
        sessionToken,
        socketId: socket.id,
      });
      if (!result.ok) {
        reply(result);
        return;
      }
      enterRoom(result.room.code, result.playerId, sessionToken);
      reply({
        ok: true,
        roomCode: result.room.code,
        playerId: result.playerId,
      });
      broadcastLobby(io, lobbyService, result.room);
      // Restores the right screen and private info (or the lobby when
      // there is no game for this player); the others get fresh
      // connection status.
      await gameRunner.syncPresence(result.room.code);
      // A player has one live socket. Drop the old one (another tab, or a
      // connection that died while the phone was locked).
      const { previousSocketId } = result;
      if (previousSocketId && previousSocketId !== socket.id) {
        io.in(previousSocketId).disconnectSockets(true);
      }
    }),
  );

  socket.on(SOCKET_IO_EVENTS.DISCONNECT, async () => {
    const { sessionToken } = socket.data;
    if (!sessionToken) {
      return;
    }
    try {
      const room = await lobbyService.markDisconnected({
        sessionToken,
        socketId: socket.id,
      });
      if (room) {
        broadcastLobby(io, lobbyService, room);
        // The game never pauses; this only tells the game who is offline.
        await gameRunner.syncPresence(room.code);
      }
    } catch (error) {
      console.error("[sockets] disconnect failed:", error);
    }
  });
}
