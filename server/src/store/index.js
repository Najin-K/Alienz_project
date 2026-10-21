/**
 * @file Picks the room store the server uses. Only the in-memory store
 * exists today; a Redis or database store would be chosen here.
 * 
 * @version 1.0
 */

import { createMemoryRoomStore } from './memoryRoomStore.js';

/**
 * Creates the room store for this server.
 *
 * @returns {import('./roomStore.js').RoomStore} The store.
 */
export function createRoomStore() {
  return createMemoryRoomStore();
}
