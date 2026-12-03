/**
 * @file Lobby logic: create, join, leave, and resume a room. Validates
 * input, keeps names unique, hands host to the earliest joiner when the
 * host leaves, and builds the public lobby view that is safe to broadcast.
 * Every change is reported to the room lifecycle (roomLifecycle.js), which
 * deletes rooms nobody is using. No socket code lives here; see
 * sockets/lobbyHandlers.js.
 *
 * @version 1.0
 */

import { randomUUID } from "node:crypto";
import { GAME_ERRORS, PHASES } from "../../../shared/game.js";
import {
  LOBBY_ERRORS,
  MAX_SPECTATORS,
  NAME_MAX_LENGTH,
  isRoomCodeFormat,
  normalizeName,
  normalizeRoomCode,
} from "../../../shared/lobby.js";
import { MAX_PLAYERS, MIN_PLAYERS } from "../game/constants.js";
import { COPIES, getRole, selectableRoles } from "../game/roles.js";
import {
  checkStart,
  compactRoleSetup,
  getAvailablePreset,
  publicRoleList,
  validateRoleSetup,
} from "../game/setup.js";
import { generateRoomCode } from "./roomCode.js";

/** @typedef {import('../store/roomStore.js').Room} Room */
/** @typedef {import('../store/roomStore.js').Player} Player */
/** @typedef {import('../store/roomStore.js').RoomStore} RoomStore */
/**
 * @typedef {ReturnType<
 *   typeof import('./roomLifecycle.js').createRoomLifecycle>} RoomLifecycle
 */

/**
 * @typedef {object} PublicPlayer
 * @property {string} id Player id.
 * @property {string} name Display name.
 * @property {boolean} isHost Whether this player hosts the room.
 * @property {boolean} connected Whether this player is online.
 * @property {boolean} isBot Dev-only bot.
 * @property {boolean} spectator Watches instead of playing.
 */

/**
 * @typedef {object} PublicLobby
 * @property {string} roomCode Room code.
 * @property {string} hostId Host's player id.
 * @property {PublicPlayer[]} players Players in join order.
 * @property {boolean} inGame Whether a game is running.
 * @property {Record<string, number>} roleSetup Host's role choices.
 * @property {object[]} roleOptions Roles the host can pick, with limits
 *   and whether this build can play them yet.
 * @property {Record<string, number>} recommendedSetup Rulebook preset for
 *   the current lobby size, limited to available roles.
 * @property {{ minPlayers: number, maxPlayers: number,
 *   error: string|null }} startCheck Why Start is disabled, if it is.
 *   Counts players only, not spectators.
 * @property {number} maxSpectators Most spectators in the room.
 */

/** How many fresh codes to try before giving up on creating a room. */
const MAX_ROOM_CODE_ATTEMPTS = 20;
/** Copy limit shown for one-per-lobby roles and the Twins pair. */
const SINGLE_COPY = 1;

/**
 * @param {string} error A LOBBY_ERRORS code.
 * @returns {{ ok: false, error: string }} A failed result.
 */
function fail(error) {
  return { ok: false, error };
}

/**
 * Cleans and checks a display name.
 *
 * @param {unknown} rawName Name as sent by the client.
 * @returns {{ name: string } | { error: string }} The clean name or an
 *   error code.
 */
function validateName(rawName) {
  const name = normalizeName(rawName);
  if (name.length === 0) {
    return { error: LOBBY_ERRORS.NAME_REQUIRED };
  }
  if (name.length > NAME_MAX_LENGTH) {
    return { error: LOBBY_ERRORS.NAME_TOO_LONG };
  }
  return { name };
}

/**
 * @param {Room} room Room to check.
 * @param {string} name Clean name.
 * @returns {boolean} True when someone in the room already uses the name,
 *   ignoring case.
 */
function isNameTaken(room, name) {
  const wanted = name.toLowerCase();
  return room.players.some((player) => player.name.toLowerCase() === wanted);
}

/**
 * @param {string} name Clean display name.
 * @param {string} socketId Socket the player is on.
 * @param {boolean} [spectator] Joins as a spectator.
 * @returns {Player} A new, connected player.
 */
function createPlayer(name, socketId, spectator = false) {
  return {
    id: randomUUID(),
    name,
    sessionToken: randomUUID(),
    socketId,
    connected: true,
    joinedAt: Date.now(),
    spectator,
  };
}

/**
 * @param {Room} room Room.
 * @returns {Player[]} Members who play: everyone but spectators.
 */
function playingMembers(room) {
  return room.players.filter((player) => !player.spectator);
}

/**
 * @param {Room} room Room.
 * @returns {number} Spectators in the room.
 */
function spectatorCount(room) {
  return room.players.filter((player) => player.spectator).length;
}

/**
 * A finished game no longer counts as "in progress" (rulebook "Lobby,
 * disconnects, and joining": new players wait for the next game).
 *
 * @param {Room|null} room Room.
 * @returns {boolean} True while a game is being played.
 */
function isGameRunning(room) {
  return Boolean(room?.game) && room.game.phase !== PHASES.OVER;
}

/**
 * @param {Player[]} players Remaining players, at least one.
 * @returns {Player} The player who joined earliest.
 */
function findEarliestJoiner(players) {
  return players.reduce((earliest, player) =>
    player.joinedAt < earliest.joinedAt ? player : earliest,
  );
}

/**
 * Creates the lobby service.
 *
 * @param {RoomStore} store Where rooms are kept.
 * @param {RoomLifecycle} lifecycle Cleans up rooms nobody is using.
 * @returns {object} Lobby operations. Each resolves to { ok: true, ... }
 *   or { ok: false, error }.
 */
export function createLobbyService(store, lifecycle) {
  /**
   * Strips secrets (session tokens, socket ids) from a room so it can be
   * sent to every player in it.
   *
   * @param {Room} room Stored room.
   * @returns {PublicLobby} The safe view.
   */
  function toPublicLobby(room) {
    const playing = playingMembers(room).length;
    return {
      roomCode: room.code,
      hostId: room.hostId,
      players: room.players.map((player) => ({
        id: player.id,
        name: player.name,
        isHost: player.id === room.hostId,
        connected: player.connected,
        isBot: Boolean(player.isBot),
        spectator: Boolean(player.spectator),
      })),
      inGame: isGameRunning(room),
      roleSetup: room.roleSetup,
      roleList: publicRoleList(room.roleSetup).map(({ roleId, copies }) => ({
        id: roleId,
        name: getRole(roleId).name,
        team: getRole(roleId).team,
        copies,
      })),
      roleOptions: selectableRoles().map((role) => ({
        id: role.id,
        name: role.name,
        team: role.team,
        maxCopies:
          role.copies === COPIES.ONE_OR_MORE ? MAX_PLAYERS : SINGLE_COPY,
        isPair: role.copies === COPIES.PAIR,
        pairedWith: role.pairedWith
          ? { id: role.pairedWith, name: getRole(role.pairedWith).name }
          : null,
        available: role.available,
        summary: role.summary,
      })),
      recommendedSetup: getAvailablePreset(playing),
      startCheck: {
        minPlayers: MIN_PLAYERS,
        maxPlayers: MAX_PLAYERS,
        error: checkStart(playing, room.roleSetup),
      },
      maxSpectators: MAX_SPECTATORS,
    };
  }

  /**
   * Creates a room with the caller as host.
   *
   * @param {{ name: unknown, socketId: string }} request Request.
   * @returns {Promise<object>} { ok, room, playerId, sessionToken }.
   */
  async function createRoom({ name: rawName, socketId }) {
    const checked = validateName(rawName);
    if (checked.error) {
      return fail(checked.error);
    }
    const player = createPlayer(checked.name, socketId);
    for (let attempt = 0; attempt < MAX_ROOM_CODE_ATTEMPTS; attempt += 1) {
      const room = await store.createRoom({
        code: generateRoomCode(),
        hostId: player.id,
        createdAt: Date.now(),
        players: [player],
        roleSetup: {},
        game: null,
      });
      if (room) {
        lifecycle.roomCreated(room);
        return {
          ok: true,
          room,
          playerId: player.id,
          sessionToken: player.sessionToken,
        };
      }
    }
    return fail(LOBBY_ERRORS.SERVER_ERROR);
  }

  /**
   * Adds the caller to an existing room, as a player or a spectator.
   *
   * @param {{ roomCode: unknown, name: unknown, socketId: string,
   *   spectate?: unknown }} request Request; spectate: true joins as a
   *   spectator.
   * @returns {Promise<object>} { ok, room, playerId, sessionToken }.
   */
  async function joinRoom({
    roomCode: rawCode,
    name: rawName,
    socketId,
    spectate,
  }) {
    const asSpectator = spectate === true;
    const code = normalizeRoomCode(rawCode);
    if (!isRoomCodeFormat(code)) {
      return fail(LOBBY_ERRORS.ROOM_CODE_INVALID);
    }
    const checked = validateName(rawName);
    if (checked.error) {
      return fail(checked.error);
    }
    const room = await store.getRoom(code);
    if (!room) {
      return fail(LOBBY_ERRORS.ROOM_NOT_FOUND);
    }
    // "Nobody can join once a game starts" (rulebook "Setup"). Spectators
    // aren't players, so they may join a game in progress (Kevin,
    // 2026-12-01).
    if (isGameRunning(room) && !asSpectator) {
      return fail(LOBBY_ERRORS.GAME_IN_PROGRESS);
    }
    if (asSpectator && spectatorCount(room) >= MAX_SPECTATORS) {
      return fail(LOBBY_ERRORS.SPECTATORS_FULL);
    }
    if (isNameTaken(room, checked.name)) {
      return fail(LOBBY_ERRORS.NAME_TAKEN);
    }
    const player = createPlayer(checked.name, socketId, asSpectator);
    const updated = await store.addPlayer(code, player);
    if (!updated) {
      return fail(LOBBY_ERRORS.ROOM_NOT_FOUND);
    }
    await lifecycle.syncRoom(updated);
    return {
      ok: true,
      room: updated,
      playerId: player.id,
      sessionToken: player.sessionToken,
    };
  }

  /**
   * Removes the player from their room. Deletes the room when no people
   * are left, and hands host to the earliest joiner when the host leaves.
   * A player in a running game leaves the game first ("Leave game", see
   * the game runner); players waiting in the lobby during a game (kicked
   * or left) and everyone after Game Over can leave the room ("Lobby,
   * disconnects, and joining").
   *
   * @param {{ sessionToken: string }} request Request.
   * @returns {Promise<object>} { ok, roomCode, room } where room is null
   *   if the room was deleted.
   */
  async function leaveRoom({ sessionToken }) {
    const location = await store.findPlayerBySessionToken(sessionToken);
    if (!location) {
      return fail(LOBBY_ERRORS.NOT_IN_ROOM);
    }
    const { roomCode, playerId } = location;
    const current = await store.getRoom(roomCode);
    if (isGameRunning(current) && current.game.order.includes(playerId)) {
      return fail(LOBBY_ERRORS.GAME_IN_PROGRESS);
    }
    let room = await store.removePlayer(roomCode, playerId);
    if (!room) {
      return fail(LOBBY_ERRORS.NOT_IN_ROOM);
    }
    const people = room.players.filter((player) => !player.isBot);
    if (people.length === 0) {
      await lifecycle.syncRoom(room);
      return { ok: true, roomCode, room: null };
    }
    if (room.hostId === playerId) {
      // The host plays (rulebook "Setup"), so a player takes over when
      // there is one; a spectator who becomes host starts playing.
      const playing = people.filter((player) => !player.spectator);
      const nextHost = findEarliestJoiner(
        playing.length > 0 ? playing : people,
      );
      room = (await store.setHost(roomCode, nextHost.id)) ?? room;
      if (nextHost.spectator) {
        room = (await store.setSpectator(roomCode, nextHost.id, false)) ?? room;
      }
    }
    await lifecycle.syncRoom(room);
    return { ok: true, roomCode, room };
  }

  /**
   * Re-attaches a returning player to their room on a new socket.
   *
   * @param {{ sessionToken: unknown, socketId: string }} request Request.
   * @returns {Promise<object>} { ok, room, playerId, previousSocketId }.
   */
  async function resumeSession({ sessionToken, socketId }) {
    if (typeof sessionToken !== "string" || sessionToken.length === 0) {
      return fail(LOBBY_ERRORS.SESSION_NOT_FOUND);
    }
    const location = await store.findPlayerBySessionToken(sessionToken);
    if (!location) {
      return fail(LOBBY_ERRORS.SESSION_NOT_FOUND);
    }
    const { roomCode, playerId } = location;
    const before = await store.getRoom(roomCode);
    const previousSocketId =
      before?.players.find((player) => player.id === playerId)?.socketId ??
      null;
    const room = await store.updatePlayerConnection(roomCode, playerId, {
      connected: true,
      socketId,
    });
    if (!room) {
      return fail(LOBBY_ERRORS.SESSION_NOT_FOUND);
    }
    await lifecycle.syncRoom(room);
    return { ok: true, room, playerId, previousSocketId };
  }

  /**
   * Marks a player offline when their socket drops. Ignores sockets that
   * have already been replaced by a newer one for the same player.
   *
   * @param {{ sessionToken: string, socketId: string }} request Request.
   * @returns {Promise<Room|null>} The updated room, or null if nothing
   *   changed.
   */
  async function markDisconnected({ sessionToken, socketId }) {
    const location = await store.findPlayerBySessionToken(sessionToken);
    if (!location) {
      return null;
    }
    const { roomCode, playerId } = location;
    const room = await store.getRoom(roomCode);
    const player = room?.players.find((entry) => entry.id === playerId);
    if (!player || player.socketId !== socketId) {
      return null;
    }
    const updated = await store.updatePlayerConnection(roomCode, playerId, {
      connected: false,
      socketId: null,
    });
    if (updated) {
      await lifecycle.syncRoom(updated);
    }
    return updated;
  }

  /**
   * Replaces the host's role choices (rulebook "Setup": the host picks
   * which roles are in the game). Only the host may do this, and only in
   * the lobby. Lobby size is checked at Start, not here.
   *
   * @param {{ roomCode: string, playerId: string, roleSetup: unknown }}
   *   request Request.
   * @returns {Promise<object>} { ok, room }.
   */
  async function setRoleSetup({ roomCode, playerId, roleSetup }) {
    const room = await store.getRoom(roomCode);
    if (!room) {
      return fail(LOBBY_ERRORS.NOT_IN_ROOM);
    }
    if (room.hostId !== playerId) {
      return fail(GAME_ERRORS.NOT_HOST);
    }
    if (room.game) {
      return fail(GAME_ERRORS.ALREADY_IN_GAME);
    }
    const error = validateRoleSetup(roleSetup);
    if (error) {
      return fail(error);
    }
    const updated = await store.setRoleSetup(
      roomCode,
      compactRoleSetup(roleSetup),
    );
    return updated
      ? { ok: true, room: updated }
      : fail(LOBBY_ERRORS.NOT_IN_ROOM);
  }

  /**
   * Switches a room member between playing and spectating. Only in the
   * lobby (no game, not even a finished one), never the host (rulebook
   * "Setup": the host plays like everyone else), and only while the room
   * has room for another spectator.
   *
   * @param {{ roomCode: string, playerId: string, spectate: unknown }}
   *   request Request; spectate: true to watch, false to play.
   * @returns {Promise<object>} { ok, room }.
   */
  async function setSpectator({ roomCode, playerId, spectate }) {
    const room = await store.getRoom(roomCode);
    const player = room?.players.find((entry) => entry.id === playerId);
    if (!player) {
      return fail(LOBBY_ERRORS.NOT_IN_ROOM);
    }
    if (room.game) {
      return fail(LOBBY_ERRORS.GAME_IN_PROGRESS);
    }
    const wanted = spectate === true;
    if (wanted && room.hostId === playerId) {
      return fail(LOBBY_ERRORS.HOST_CANNOT_SPECTATE);
    }
    if (wanted && !player.spectator && spectatorCount(room) >= MAX_SPECTATORS) {
      return fail(LOBBY_ERRORS.SPECTATORS_FULL);
    }
    const updated = await store.setSpectator(roomCode, playerId, wanted);
    return updated
      ? { ok: true, room: updated }
      : fail(LOBBY_ERRORS.NOT_IN_ROOM);
  }

  return {
    toPublicLobby,
    createRoom,
    joinRoom,
    leaveRoom,
    resumeSession,
    markDisconnected,
    setRoleSetup,
    setSpectator,
  };

}
