/**
 * @file Dev-only socket handlers. sockets/index.js registers them only
 * when dev tools exist (NODE_ENV=development); in production these events
 * have no listener and time out on the client.
 *
 * @version 1.0
 */

import { DEV_EVENTS } from "../../../shared/events.js";
import { LOBBY_ERRORS } from "../../../shared/lobby.js";
import { broadcastLobby, withAck } from "./withAck.js";

/**
 * Registers dev events on one socket.
 *
 * @param {import('socket.io').Server} io Socket.IO server.
 * @param {import('socket.io').Socket} socket The connected socket.
 * @param {object} services Services.
 * @param {object} services.lobbyService Lobby operations.
 * @param {object} services.gameRunner Game runner.
 * @param {object} services.devTools Dev tools.
 */
export function registerDevHandlers(
  io,
  socket,
  { lobbyService, gameRunner, devTools },
) {
  /**
   * @param {string} eventName DEV_EVENTS value.
   * @param {(roomCode: string, payload: object) => Promise<object>} handle
   *   Does the work; resolves to the reply.
   */
  function onDevEvent(eventName, handle) {
    socket.on(
      eventName,
      withAck(eventName, async (payload, reply) => {
        const { roomCode } = socket.data;
        if (!roomCode) {
          reply({ ok: false, error: LOBBY_ERRORS.NOT_IN_ROOM });
          return;
        }
        reply(await handle(roomCode, payload));
      }),
    );
  }

  onDevEvent(DEV_EVENTS.ADD_BOTS, async (roomCode, { count }) => {
    const result = await devTools.addBots({ roomCode, count });
    if (result.ok) {
      broadcastLobby(io, lobbyService, result.room);
    }
    return result.ok ? { ok: true } : result;
  });

  onDevEvent(DEV_EVENTS.REVEAL_ALL, (roomCode) =>
    devTools.revealRoles({ roomCode }),
  );

  onDevEvent(DEV_EVENTS.END_GAME, async (roomCode) => {
    const result = await gameRunner.endGame({ roomCode });
    if (result.ok && result.room) {
      broadcastLobby(io, lobbyService, result.room);
    }
    return result.ok ? { ok: true } : result;
  });

  onDevEvent(DEV_EVENTS.SKIP_PHASE, (roomCode) =>
    gameRunner.hostSkipPhase({
      roomCode,
      playerId: socket.data.playerId,
    }),
  );
}
