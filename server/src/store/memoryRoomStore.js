/**
 * @file In-memory room store. Everything is lost when the server restarts.
 * Implements the RoomStore contract in roomStore.js.
 *
 * @version 1.0
 */

/** @typedef {import('./roomStore.js').Room} Room */
/** @typedef {import('./roomStore.js').RoomStore} RoomStore */
/** @typedef {import('./roomStore.js').PlayerLocation} PlayerLocation */

/**
 * Returns a deep copy so callers never hold a reference into the store.
 *
 * @template T
 * @param {T|undefined} value Value to copy.
 * @returns {T|null} The copy, or null when there is no value.
 */
function copyOrNull(value) {
  return value === undefined || value === null ? null : structuredClone(value);
}

/**
 * Creates an empty in-memory room store.
 *
 * @returns {RoomStore} The store.
 */
export function createMemoryRoomStore() {
  /** @type {Map<string, Room>} Rooms by code. */
  const rooms = new Map();
  /** @type {Map<string, PlayerLocation>} Player locations by token. */
  const sessions = new Map();

  /**
   * Finds a member inside a stored room.
   *
   * @param {Room} room Stored room.
   * @param {string} playerId Player id.
   * @returns {import('./roomStore.js').Player|undefined} The player.
   */
  function findPlayer(room, playerId) {
    return room.members.find((player) => player.id === playerId);
  }

  return {
    async createRoom(room) {
      if (rooms.has(room.code)) {
        return null;
      }
      const stored = structuredClone(room);
      rooms.set(stored.code, stored);
      for (const player of stored.members) {
        sessions.set(player.sessionToken, {
          roomCode: stored.code,
          playerId: player.id,
        });
      }
      return copyOrNull(stored);
    },

    async getRoom(code) {
      return copyOrNull(rooms.get(code));
    },

    async deleteRoom(code) {
      const room = rooms.get(code);
      if (!room) {
        return false;
      }
      for (const player of room.members) {
        sessions.delete(player.sessionToken);
      }
      rooms.delete(code);
      return true;
    },

    async addPlayer(code, player) {
      const room = rooms.get(code);
      if (!room) {
        return null;
      }
      room.members.push(structuredClone(player));
      sessions.set(player.sessionToken, {
        roomCode: code,
        playerId: player.id,
      });
      return copyOrNull(room);
    },

    async removePlayer(code, playerId) {
      const room = rooms.get(code);
      const player = room && findPlayer(room, playerId);
      if (!player) {
        return null;
      }
      room.members = room.members.filter((entry) => entry.id !== playerId);
      sessions.delete(player.sessionToken);
      return copyOrNull(room);
    },

    async updatePlayerConnection(code, playerId, { connected, socketId }) {
      const room = rooms.get(code);
      const player = room && findPlayer(room, playerId);
      if (!player) {
        return null;
      }
      player.connected = connected;
      player.socketId = socketId;
      return copyOrNull(room);
    },

    async setHost(code, playerId) {
      const room = rooms.get(code);
      if (!room || !findPlayer(room, playerId)) {
        return null;
      }
      room.hostId = playerId;
      return copyOrNull(room);
    },

    async setRoleSetup(code, roleSetup) {
      const room = rooms.get(code);
      if (!room) {
        return null;
      }
      room.roleSetup = structuredClone(roleSetup);
      return copyOrNull(room);
    },

    async setSpectator(code, playerId, spectator) {
      const room = rooms.get(code);
      const player = room && findPlayer(room, playerId);
      if (!player) {
        return null;
      }
      player.spectator = spectator;
      return copyOrNull(room);
    },

    async saveGame(code, game) {

      const room = rooms.get(code);
      if (!room) {
        return null;
      }
      room.game = structuredClone(game);
      return copyOrNull(room);
    },

    async findPlayerBySessionToken(sessionToken) {
      return copyOrNull(sessions.get(sessionToken));
    },
  };
}
