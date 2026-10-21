/**
 * @file Shared helpers for socket handlers: a wrapper that always gives a
 * handler a reply function and never lets it throw, and the lobby
 * broadcast.
 * 
 * @version 1.0
 */

import { SERVER_EVENTS } from '../../../shared/events.js';
import { LOBBY_ERRORS } from '../../../shared/lobby.js';

/**
 * Wraps a handler so it always has a reply function and never throws.
 * Clients that send no payload still get an empty object.
 *
 * @param {string} eventName Event name, for error logs.
 * @param {(payload: object, reply: Function) => Promise<void>} handler
 *   The handler.
 * @returns {(payload: unknown, ack: unknown) => Promise<void>} Listener.
 */
export function withAck(eventName, handler) {
  return async (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const body = payload !== null && typeof payload === 'object' ? payload : {};
    try {
      await handler(body, reply);
    } catch (error) {
      console.error(`[sockets] ${eventName} failed:`, error);
      reply({ ok: false, error: LOBBY_ERRORS.SERVER_ERROR });
    }
  };
}

/**
 * Sends the public lobby to everyone in the room.
 *
 * @param {import('socket.io').Server} io Socket.IO server.
 * @param {{ toPublicLobby: Function }} lobbyService Lobby service.
 * @param {import('../store/roomStore.js').Room} room Room to send.
 */
export function broadcastLobby(io, lobbyService, room) {
  io.to(room.code).emit(
    SERVER_EVENTS.LOBBY_UPDATE,
    lobbyService.toPublicLobby(room),
  );
}
