/**
 * @file Room lifecycle: removes rooms nobody is using. A room with no
 * players is deleted at once. A room whose players are all disconnected
 * gets a grace timer, so someone who just locked their phone can come back;
 * if nobody does, the room is deleted. No socket code lives here.
 * @author Kevin Tran
 * @version 1.0
 */

/** @typedef {import('../store/roomStore.js').Room} Room */
/** @typedef {import('../store/roomStore.js').RoomStore} RoomStore */

const MS_PER_SECOND = 1000;
const REASON_LAST_PLAYER_LEFT = 'last player left';

/**
 * @param {Room} room Room to check.
 * @returns {import('../store/roomStore.js').Player[]} Real people in the
 *   room. Dev-only bots never keep a room alive.
 */
function people(room) {
  return room.players.filter((player) => !player.isBot);
}

/**
 * @param {Room} room Room to check.
 * @returns {boolean} True when at least one person is online.
 */
function hasConnectedPlayer(room) {
  return people(room).some((player) => player.connected);
}

/**
 * Creates the lifecycle manager for a store.
 *
 * @param {RoomStore} store Where rooms are kept.
 * @param {object} options Options.
 * @param {number} options.graceMs How long a room with nobody connected is
 *   kept before it is deleted.
 * @param {(message: string) => void} [options.log] Receives lifecycle
 *   messages. Defaults to no logging.
 * @returns {{ roomCreated: (room: Room) => void,
 *   syncRoom: (room: Room) => Promise<void>,
 *   hasPendingCleanup: (code: string) => boolean }} Lifecycle operations.
 */
export function createRoomLifecycle(store, { graceMs, log = () => {} }) {
  /** @type {Map<string, ReturnType<typeof setTimeout>>} Timers by code. */
  const timers = new Map();
  const graceSeconds = graceMs / MS_PER_SECOND;

  /**
   * Stops a room's cleanup timer.
   *
   * @param {string} code Room code.
   * @returns {boolean} True if a timer was running.
   */
  function cancelCleanup(code) {
    const timer = timers.get(code);
    if (timer === undefined) {
      return false;
    }
    clearTimeout(timer);
    timers.delete(code);
    return true;
  }

  /**
   * Deletes a room and any timer it has.
   *
   * @param {string} code Room code.
   * @param {string} reason Why, for the log.
   */
  async function deleteRoom(code, reason) {
    cancelCleanup(code);
    if (await store.deleteRoom(code)) {
      log(`deleted ${code} (${reason})`);
    }
  }

  /**
   * Runs when a grace timer ends. Deletes the room only if nobody came
   * back in the meantime.
   *
   * @param {string} code Room code.
   */
  async function expire(code) {
    timers.delete(code);
    const room = await store.getRoom(code);
    if (room && !hasConnectedPlayer(room)) {
      await deleteRoom(code, `nobody returned within ${graceSeconds}s`);
    }
  }

  /**
   * Starts a room's grace timer, unless one is already running.
   *
   * @param {string} code Room code.
   */
  function scheduleCleanup(code) {
    if (timers.has(code)) {
      return;
    }
    const timer = setTimeout(() => {
      expire(code).catch((error) => {
        console.error(`[rooms] cleanup of ${code} failed:`, error);
      });
    }, graceMs);
    timers.set(code, timer);
    log(
      `${code}: nobody connected, deleting in ${graceSeconds}s `
      + 'unless someone returns',
    );
  }

  /**
   * Records that a room was created.
   *
   * @param {Room} room The new room.
   */
  function roomCreated(room) {
    log(`created ${room.code}`);
  }

  /**
   * Brings a room's cleanup in line with who is in it. Call after every
   * change to a room's players or their connections.
   * - No people (bots don't count): delete now.
   * - Someone connected: cancel any timer.
   * - People, but nobody connected: start the grace timer.
   *
   * @param {Room} room The room as it is now.
   */
  async function syncRoom(room) {
    if (people(room).length === 0) {
      await deleteRoom(room.code, REASON_LAST_PLAYER_LEFT);
      return;
    }
    if (hasConnectedPlayer(room)) {
      if (cancelCleanup(room.code)) {
        log(`${room.code}: player back, cleanup cancelled`);
      }
      return;
    }
    scheduleCleanup(room.code);
  }

  /**
   * @param {string} code Room code.
   * @returns {boolean} True while the room's grace timer is running.
   */
  function hasPendingCleanup(code) {
    return timers.has(code);
  }

  return { roomCreated, syncRoom, hasPendingCleanup };
}
