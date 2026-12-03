/**
 * @file The room store contract. Callers only use these methods, so the
 * in-memory store can be swapped for Redis or a database without changing
 * them.
 *
 * Every implementation must follow these rules:
 * - Every method is async and returns a Promise, even in memory.
 * - Rooms and players go in and come out as plain, serializable objects.
 *   Callers get copies: changing a returned object never changes the store.
 * - A method that targets a missing room or player resolves to null
 *   instead of throwing.
 *
 * This file holds types only. See memoryRoomStore.js for an implementation.
 *
 * @version 1.0
 */

/**
 * A room member: someone who plays, or (with `spectator`) watches.
 *
 * @typedef {object} Player
 * @property {string} id Public player id. Safe to show other players.
 * @property {string} name Display name, unique within the room.
 * @property {string} sessionToken Secret reconnect token. Only ever sent to
 *   the player it belongs to.
 * @property {string|null} socketId Current socket, or null when offline.
 * @property {boolean} connected Whether the player has a live socket.
 * @property {number} joinedAt Join time in epoch milliseconds.
 * @property {boolean} [isBot] Dev-only bot player (NODE_ENV=development).
 * @property {boolean} [spectator] Watches games instead of playing: never
 *   dealt in, and sees every role (game/spectatorView.js).
 */

/**
 * @typedef {object} Room
 * @property {string} code Short room code players type to join.
 * @property {string} hostId Id of the player who hosts the room.
 * @property {number} createdAt Creation time in epoch milliseconds.
 * @property {Player[]} members Everyone in the room, in join order:
 *   players and spectators (`spectator` says which). Only players are
 *   dealt into a game; the game keeps its own `players`.
 * @property {Record<string, number>} roleSetup Host's role choices, by role
 *   id (public).
 * @property {object|null} game The running game (server/src/game), or
 *   null in the lobby. Never sent to clients as-is.
 */

/**
 * @typedef {object} PlayerLocation
 * @property {string} roomCode Room the player is in.
 * @property {string} playerId The player's id.
 */

/**
 * @typedef {object} ConnectionStatus
 * @property {boolean} connected Whether the player has a live socket.
 * @property {string|null} socketId The live socket, or null.
 */

/**
 * @typedef {object} RoomStore
 * @property {(room: Room) => Promise<Room|null>} createRoom
 *   Saves a new room. Resolves null if the code is already in use.
 * @property {(code: string) => Promise<Room|null>} getRoom
 *   Loads a room by code.
 * @property {(code: string) => Promise<boolean>} deleteRoom
 *   Deletes a room and its members' sessions. Resolves false if missing.
 * @property {(code: string, player: Player) => Promise<Room|null>} addPlayer
 *   Adds a member to the end of a room's `members`.
 * @property {(code: string, playerId: string) => Promise<Room|null>}
 *   removePlayer Removes a member and forgets their session.
 * @property {(code: string, playerId: string,
 *   status: ConnectionStatus) => Promise<Room|null>} updatePlayerConnection
 *   Records whether a player is connected and on which socket.
 * @property {(code: string, playerId: string) => Promise<Room|null>} setHost
 *   Makes a player in the room the host.
 * @property {(code: string,
 *   roleSetup: Record<string, number>) => Promise<Room|null>} setRoleSetup
 *   Replaces the host's role choices.
 * @property {(code: string, playerId: string,
 *   spectator: boolean) => Promise<Room|null>} setSpectator
 *   Marks a player as a spectator, or as playing again.

 * @property {(code: string, game: object|null) => Promise<Room|null>}
 *   saveGame Replaces the room's game (null ends it).
 * @property {(sessionToken: string) => Promise<PlayerLocation|null>}
 *   findPlayerBySessionToken Finds which room and player a token belongs to.
 */

export {};
