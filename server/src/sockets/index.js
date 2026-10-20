/**
 * @file Wires every socket event handler onto new connections.
 * 
 * @version 1.0
 */

import { SOCKET_IO_EVENTS } from '../../../shared/events.js';
import { registerDevHandlers } from './devHandlers.js';
import { registerGameHandlers } from './gameHandlers.js';
import { registerLobbyHandlers } from './lobbyHandlers.js';

/**
 * Registers handlers for every socket that connects.
 *
 * @param {import('socket.io').Server} io Socket.IO server.
 * @param {object} services Services.
 * @param {object} services.lobbyService Lobby operations.
 * @param {object} services.gameRunner Game runner.
 * @param {object|null} services.devTools Dev tools, or null outside
 *   development. Dev events are only registered when present.
 */
export function registerSocketHandlers(io, services) {
  io.on(SOCKET_IO_EVENTS.CONNECTION, (socket) => {
    registerLobbyHandlers(io, socket, services);
    registerGameHandlers(io, socket, services);
    if (services.devTools) {
      registerDevHandlers(io, socket, services);
    }
  });
}
