/**
 * @file Game runner: connects the pure engine (server/src/game) to the
 * outside world. It loads and saves rooms, runs phase timers, applies
 * player requests through the engine, and sends each player their own
 * view from getPlayerView. Raw game state is never emitted.
 *
 * Work for one room runs one task at a time, so a timer and a request can
 * never interleave on the same game.
 *
 * @version 1.0
 */

import { randomUUID } from "node:crypto";
import { SERVER_EVENTS } from "../../../shared/events.js";
import { DEPARTURE_KINDS, GAME_ERRORS, PHASES } from "../../../shared/game.js";
import { LOBBY_ERRORS } from "../../../shared/lobby.js";
import {
  advance,
  castVote,
  closeVote,
  createGame,
  nextDeadline,
  setOffline,
  skipPhase,
  submitNightAction,
} from "../game/engine.js";
import { DEFAULT_PHASE_SECONDS } from "../game/phases.js";
import { cryptoRandom } from "../game/random.js";
import { removePlayer } from "../game/removal.js";
import { checkStart } from "../game/setup.js";
import { getSpectatorView } from "../game/spectatorView.js";
import { getPlayerView } from "../game/view.js";

/** @typedef {import('../store/roomStore.js').Room} Room */

/**
 * @param {string} error Error code.
 * @returns {{ ok: false, error: string }} A failed result.
 */
function fail(error) {
  return { ok: false, error };
}

/**
 * @param {Room} room Room, with each player's connection status.
 * @param {object} game The room's game.
 * @returns {string[]} Players in the game who are disconnected. Dev bots
 *   are always connected.
 */
function offlineIdsOf(room, game) {
  return game.order.filter((id) => {
    const player = room.members.find((entry) => entry.id === id);
    return Boolean(player) && !player.connected && !player.isBot;
  });
}

/**
 * @param {Room} room Room.
 * @returns {object[]} Room members who play: everyone but spectators.
 */
function playersOf(room) {
  return room.members.filter((player) => !player.spectator);
}

/**
 * @param {object|null} game A game, or null.
 * @returns {boolean} True while the game is being played (not over).
 */
function isRunning(game) {
  return Boolean(game) && game.phase !== PHASES.OVER;
}

/**
 * Creates the game runner.
 *
 * @param {object} options Options.
 * @param {import('socket.io').Server} options.io Socket.IO server.
 * @param {import('../store/roomStore.js').RoomStore} options.store Rooms.
 * @param {import('../game/random.js').RandomSource} [options.random]
 *   Random source for dealing.
 * @param {Record<string, number>} [options.phaseSeconds] Timed phase
 *   lengths; the rulebook values unless a dev override is set.
 * @param {() => number} [options.clock] Current time (epoch ms).
 * @param {((game: object, room: Room, now: number) => object)|null}
 *   [options.autoPlay] Dev only: lets bot players act after each change.
 * @param {(room: Room) => void} [options.onGameEnded] Called when a game
 *   stops running (Game Over, or ended by the dev tools), so the lobby
 *   can be sent again to players waiting there.
 * @returns {object} Runner operations.
 */
export function createGameRunner({
  io,
  store,
  random = cryptoRandom,
  phaseSeconds = DEFAULT_PHASE_SECONDS,
  clock = Date.now,
  autoPlay = null,
  onGameEnded = () => {},
}) {
  /** @type {Map<string, ReturnType<typeof setTimeout>>} */
  const timers = new Map();
  /** @type {Map<string, Promise<unknown>>} */
  const queues = new Map();

  /**
   * Runs a task after every earlier task for the same room.
   *
   * @template T
   * @param {string} code Room code.
   * @param {() => Promise<T>} task Work to do.
   * @returns {Promise<T>} The task's result.
   */
  function serialize(code, task) {
    const previous = queues.get(code) ?? Promise.resolve();
    const current = previous.then(task, task);
    const settled = current.then(
      () => {},
      () => {},
    );
    queues.set(code, settled);
    settled.then(() => {
      if (queues.get(code) === settled) {
        queues.delete(code);
      }
    });
    return current;
  }

  /**
   * Sends one room member their view: null when there is no game, the
   * spectator view for a spectator who isn't in the game, otherwise their
   * own player view (null when they were kicked or left).
   *
   * @param {Room} room Room.
   * @param {string} playerId Player id.
   */
  function sendView(room, playerId) {
    const player = room.members.find((entry) => entry.id === playerId);
    if (!player?.socketId || player.isBot) {
      return;
    }
    let view = null;
    if (room.game && player.spectator && !room.game.players[playerId]) {
      view = getSpectatorView(room.game, room, playerId, clock());
    } else if (room.game) {
      view = getPlayerView(room.game, room, playerId, clock());
    }
    io.to(player.socketId).emit(SERVER_EVENTS.GAME_VIEW, view);
  }

  /** @param {Room} room Room whose members should get fresh views. */
  function broadcastViews(room) {
    for (const player of room.members) {
      sendView(room, player.id);
    }
  }

  /** @param {string} code Room code whose timer should stop. */
  function clearTimer(code) {
    clearTimeout(timers.get(code));
    timers.delete(code);
  }

  /** @param {Room} room Room whose next deadline needs a timer. */
  function schedule(room) {
    clearTimer(room.code);
    const due = room.game ? nextDeadline(room.game) : null;
    if (due === null) {
      return;
    }
    const timer = setTimeout(
      () => {
        tick(room.code).catch((error) => {
          console.error(`[game] timer for ${room.code} failed:`, error);
        });
      },
      Math.max(0, due - clock()),
    );
    timers.set(room.code, timer);
  }

  /**
   * Saves a new game state, sends views, and sets the next timer. First
   * records who in the game is disconnected right now, so the vote's
   * lock-in always matches the room.
   *
   * @param {Room} room Room before the change, as read in this task.
   * @param {object|null} game New game state.
   * @returns {Promise<Room|null>} The saved room.
   */
  async function commit(room, game) {
    const synced = game
      ? setOffline(game, offlineIdsOf(room, game), clock())
      : null;
    const next = synced && autoPlay ? autoPlay(synced, room, clock()) : synced;
    const saved = await store.saveGame(room.code, next);
    if (saved) {
      broadcastViews(saved);
      schedule(saved);
      if (isRunning(room.game) && !isRunning(saved.game)) {
        onGameEnded(saved);
      }
    } else {
      clearTimer(room.code);
    }
    return saved;
  }

  /**
   * Handles a phase deadline.
   *
   * @param {string} code Room code.
   */
  function tick(code) {
    return serialize(code, async () => {
      const room = await store.getRoom(code);
      if (!room?.game) {
        clearTimer(code);
        return;
      }
      const game = advance(room.game, clock());
      if (game === room.game) {
        schedule(room);
        return;
      }
      await commit(room, game);
    });
  }

  /**
   * Call after a player connects or disconnects. The game never pauses;
   * this only records who is offline (which can start the vote's lock-in)
   * and sends everyone a fresh view, or null when there is no game, so a
   * returning player sees the right screen.
   *
   * @param {string} code Room code.
   * @returns {Promise<void>} Resolves when the views are sent.
   */
  function syncPresence(code) {
    return serialize(code, async () => {
      const room = await store.getRoom(code);
      if (!room) {
        return;
      }
      if (room.game) {
        await commit(room, room.game);
      } else {
        broadcastViews(room);
      }
    });
  }

  /**
   * Applies one player request to the room's game.
   *
   * @param {string} code Room code.
   * @param {(room: Room) => ({ game: object } | { error: string })} apply
   *   Engine call.
   * @returns {Promise<object>} { ok } or { ok: false, error }.
   */
  function applyToGame(code, apply) {
    return serialize(code, async () => {
      const room = await store.getRoom(code);
      if (!room?.game) {
        return fail(GAME_ERRORS.NOT_IN_GAME);
      }
      const result = apply(room);
      if (result.error) {
        return fail(result.error);
      }
      await commit(room, result.game);
      return { ok: true };
    });
  }

  /**
   * Starts a game. Host only; checks lobby size and role setup.
   *
   * @param {{ roomCode: string, playerId: string }} request Request.
   * @returns {Promise<object>} { ok, room }.
   */
  function startGame({ roomCode, playerId }) {
    return serialize(roomCode, async () => {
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
      // Spectators are never dealt in and don't count toward 5 to 20.
      const players = playersOf(room);
      const error = checkStart(players.length, room.roleSetup);
      if (error) {
        return fail(error);
      }
      // Players who are offline still start in the game ("Lobby,
      // disconnects, and joining"); commit marks them disconnected.
      const game = createGame({
        id: randomUUID(),
        playerIds: players.map((player) => player.id),
        roleSetup: room.roleSetup,
        random,
        now: clock(),
        phaseSeconds,
        names: Object.fromEntries(
          players.map((player) => [player.id, player.name]),
        ),
      });
      const saved = await commit(room, game);
      return saved ? { ok: true, room: saved } : fail(LOBBY_ERRORS.NOT_IN_ROOM);
    });
  }

  /**
   * @param {{ roomCode: string, playerId: string, action: object }} request
   *   Night action request.
   */
  function nightAction({ roomCode, playerId, action }) {
    return applyToGame(roomCode, (room) =>
      submitNightAction(room.game, playerId, action),
    );
  }

  /**
   * @param {{ roomCode: string, playerId: string, ballot: object }} request
   *   Ballot request.
   */
  function vote({ roomCode, playerId, ballot }) {
    return applyToGame(roomCode, (room) =>
      castVote(room.game, playerId, ballot, clock()),
    );
  }

  /**
   * Closes the vote early. Host only ("Voting").
   *
   * @param {{ roomCode: string, playerId: string }} request Request.
   */
  function hostCloseVote({ roomCode, playerId }) {
    return applyToGame(roomCode, (room) =>
      room.hostId === playerId
        ? closeVote(room.game, clock())
        : { error: GAME_ERRORS.NOT_HOST },
    );
  }

  /**
   * Dev only: the host ends the current phase at once, as if its timer had
   * run out (see skipPhase). Only the dev socket handlers call this.
   *
   * @param {{ roomCode: string, playerId: string }} request Request.
   */
  function hostSkipPhase({ roomCode, playerId }) {
    return applyToGame(roomCode, (room) =>
      room.hostId === playerId
        ? skipPhase(room.game, clock())
        : { error: GAME_ERRORS.NOT_HOST },
    );
  }

  /**
   * The host kicks another player out of the game in progress ("Lobby,
   * disconnects, and joining"). They stay in the room and wait in the
   * lobby for the next game.
   *
   * @param {{ roomCode: string, playerId: string, targetId: string }}
   *   request Request; playerId is the host.
   * @returns {Promise<object>} { ok } or { ok: false, error }.
   */
  function kickPlayer({ roomCode, playerId, targetId }) {
    return applyToGame(roomCode, (room) => {
      if (room.hostId !== playerId) {
        return { error: GAME_ERRORS.NOT_HOST };
      }
      if (targetId === playerId) {
        return { error: GAME_ERRORS.CANNOT_KICK_SELF };
      }
      return removePlayer(room.game, targetId, DEPARTURE_KINDS.KICKED, clock());
    });
  }

  /**
   * A player other than the host leaves the game in progress; it works
   * like a kick ("Lobby, disconnects, and joining").
   *
   * @param {{ roomCode: string, playerId: string }} request Request.
   * @returns {Promise<object>} { ok } or { ok: false, error }.
   */
  function leaveGame({ roomCode, playerId }) {
    return applyToGame(roomCode, (room) =>
      room.hostId === playerId
        ? { error: GAME_ERRORS.HOST_CANNOT_LEAVE }
        : removePlayer(room.game, playerId, DEPARTURE_KINDS.LEFT, clock()),
    );
  }

  /**
   * Play Again: after Game Over, the host returns everyone to the lobby
   * in the same room, keeping the players and the role setup. Players who
   * were kicked or left are in the room too, so they play the next game.
   *
   * @param {{ roomCode: string, playerId: string }} request Request.
   * @returns {Promise<object>} { ok, room }.
   */
  function playAgain({ roomCode, playerId }) {
    return serialize(roomCode, async () => {
      const room = await store.getRoom(roomCode);
      if (!room?.game) {
        return fail(GAME_ERRORS.NOT_IN_GAME);
      }
      if (room.hostId !== playerId) {
        return fail(GAME_ERRORS.NOT_HOST);
      }
      if (room.game.phase !== PHASES.OVER) {
        return fail(GAME_ERRORS.WRONG_PHASE);
      }
      const saved = await commit(room, null);
      return { ok: true, room: saved };
    });
  }

  /**
   * Dev only: ends the game and returns everyone to the lobby.
   *
   * @param {{ roomCode: string }} request Request.
   * @returns {Promise<object>} { ok, room }.
   */
  function endGame({ roomCode }) {
    return serialize(roomCode, async () => {
      const room = await store.getRoom(roomCode);
      if (!room?.game) {
        return fail(GAME_ERRORS.NOT_IN_GAME);
      }
      const saved = await commit(room, null);
      return { ok: true, room: saved };
    });
  }

  return {
    startGame,
    nightAction,
    vote,
    hostCloseVote,
    hostSkipPhase,
    kickPlayer,
    leaveGame,
    playAgain,
    endGame,
    syncPresence,
  };
}
