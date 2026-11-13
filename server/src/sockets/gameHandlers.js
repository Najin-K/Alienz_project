/**
 * @file Thin socket handlers for the game. Each one checks the socket is
 * in a room, passes the request to the lobby service or game runner, and
 * answers through the acknowledgement. Game rules live in server/src/game;
 * players receive their views from the runner.
 *
 * @version 1.0
 */

import { CLIENT_EVENTS } from "../../../shared/events.js";
import { LOBBY_ERRORS } from "../../../shared/lobby.js";
import { broadcastLobby, withAck } from "./withAck.js";

/**
 * Registers game events on one socket.
 *
 * @param {import('socket.io').Server} io Socket.IO server.
 * @param {import('socket.io').Socket} socket The connected socket.
 * @param {object} services Services.
 * @param {object} services.lobbyService Lobby operations.
 * @param {object} services.gameRunner Game runner.
 */
export function registerGameHandlers(io, socket, { lobbyService, gameRunner }) {
  /**
   * Registers a handler that needs the caller's room and player id.
   *
   * @param {string} eventName CLIENT_EVENTS value.
   * @param {(request: { roomCode: string, playerId: string },
   *   payload: object) => Promise<object>} handle Does the work; resolves
   *   to the reply.
   */
  function onPlayerEvent(eventName, handle) {
    socket.on(
      eventName,
      withAck(eventName, async (payload, reply) => {
        const { roomCode, playerId } = socket.data;
        if (!roomCode || !playerId) {
          reply({ ok: false, error: LOBBY_ERRORS.NOT_IN_ROOM });
          return;
        }
        reply(await handle({ roomCode, playerId }, payload));
      }),
    );
  }

  onPlayerEvent(CLIENT_EVENTS.ROLES_SET, async (request, { roles }) => {
    const result = await lobbyService.setRoleSetup({
      ...request,
      roleSetup: roles,
    });
    if (!result.ok) {
      return result;
    }
    broadcastLobby(io, lobbyService, result.room);
    return { ok: true };
  });

  onPlayerEvent(CLIENT_EVENTS.GAME_START, async (request) => {
    const result = await gameRunner.startGame(request);
    if (!result.ok) {
      return result;
    }
    broadcastLobby(io, lobbyService, result.room);
    return { ok: true };
  });

  onPlayerEvent(
    CLIENT_EVENTS.NIGHT_ACTION,
    (request, { kind, targetIds, roleIds, text, set }) =>
      gameRunner.nightAction({
        ...request,
        action: { kind, targetIds, roleIds, text, set },
      }),
  );

  onPlayerEvent(CLIENT_EVENTS.VOTE_CAST, (request, { targetId, abstain }) =>
    gameRunner.vote({ ...request, ballot: { targetId, abstain } }),
  );

  onPlayerEvent(CLIENT_EVENTS.VOTE_CLOSE, (request) =>
    gameRunner.hostCloseVote(request),
  );

  onPlayerEvent(CLIENT_EVENTS.GAME_KICK, (request, { playerId }) =>
    gameRunner.kickPlayer({ ...request, targetId: playerId }),
  );

  onPlayerEvent(CLIENT_EVENTS.GAME_LEAVE, (request) =>
    gameRunner.leaveGame(request),
  );

  onPlayerEvent(CLIENT_EVENTS.GAME_PLAY_AGAIN, async (request) => {
    const result = await gameRunner.playAgain(request);
    if (!result.ok) {
      return result;
    }
    broadcastLobby(io, lobbyService, result.room);
    return { ok: true };
  });
}
