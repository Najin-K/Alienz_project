/**
 * @file Unit tests for room cleanup (lobby/roomLifecycle.js), driven
 * through the lobby service and the in-memory store. Uses node:test fake
 * timers, so no test waits in real time. Run with `npm test`.
 * @author Kevin Tran
 * @version 1.0
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { LOBBY_ERRORS } from '../../shared/lobby.js';
import { createLobbyService } from '../src/lobby/lobbyService.js';
import { createRoomLifecycle } from '../src/lobby/roomLifecycle.js';
import { createMemoryRoomStore } from '../src/store/memoryRoomStore.js';

const GRACE_MS = 600000;
const ONE_MS = 1;
const HALF_GRACE_MS = GRACE_MS / 2;

/** Lets the async work started by a fired timer finish. */
function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

/** Builds a fresh store, lifecycle, and lobby service with a log spy. */
function setup() {
  const store = createMemoryRoomStore();
  const messages = [];
  const lifecycle = createRoomLifecycle(store, {
    graceMs: GRACE_MS,
    log: (message) => messages.push(message),
  });
  const lobby = createLobbyService(store, lifecycle);
  return { store, lifecycle, lobby, messages };
}

/**
 * @param {ReturnType<typeof setup>['lobby']} lobby Lobby service.
 * @returns {Promise<object>} The host's create result plus its socket id.
 */
async function createRoom(lobby) {
  const socketId = 'socket-host';
  const result = await lobby.createRoom({ name: 'Alice', socketId });
  assert.equal(result.ok, true);
  return { ...result, code: result.room.code, socketId };
}

/**
 * @param {ReturnType<typeof setup>['lobby']} lobby Lobby service.
 * @param {string} code Room code.
 * @returns {Promise<object>} The guest's join result plus its socket id.
 */
async function joinRoom(lobby, code) {
  const socketId = 'socket-guest';
  const result = await lobby.joinRoom({
    roomCode: code,
    name: 'Bob',
    socketId,
  });
  assert.equal(result.ok, true);
  return { ...result, socketId };
}

/** @param {{ sessionToken: string, socketId: string }} player Player. */
function disconnect(lobby, player) {
  return lobby.markDisconnected({
    sessionToken: player.sessionToken,
    socketId: player.socketId,
  });
}

describe('room cleanup', () => {
  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout'] });
  });

  afterEach(() => {
    mock.timers.reset();
  });

  describe('when players leave', () => {
    it('deletes the room as soon as the last player leaves', async () => {
      const { store, lifecycle, lobby, messages } = setup();
      const host = await createRoom(lobby);

      const result = await lobby.leaveRoom({ sessionToken: host.sessionToken });

      assert.equal(result.ok, true);
      assert.equal(await store.getRoom(host.code), null);
      assert.equal(lifecycle.hasPendingCleanup(host.code), false);
      assert.deepEqual(messages, [
        `created ${host.code}`,
        `deleted ${host.code} (last player left)`,
      ]);
    });

    it('deletes the room when two players both leave', async () => {
      const { store, lobby } = setup();
      const host = await createRoom(lobby);
      const guest = await joinRoom(lobby, host.code);

      await lobby.leaveRoom({ sessionToken: host.sessionToken });
      assert.notEqual(await store.getRoom(host.code), null);
      await lobby.leaveRoom({ sessionToken: guest.sessionToken });

      assert.equal(await store.getRoom(host.code), null);
    });

    it('starts the timer when the last connected player leaves', async () => {
      const { store, lifecycle, lobby } = setup();
      const host = await createRoom(lobby);
      const guest = await joinRoom(lobby, host.code);
      await disconnect(lobby, host);

      await lobby.leaveRoom({ sessionToken: guest.sessionToken });

      assert.equal(lifecycle.hasPendingCleanup(host.code), true);
      mock.timers.tick(GRACE_MS);
      await flush();
      assert.equal(await store.getRoom(host.code), null);
    });
  });

  describe('timer start', () => {
    it('starts when every player is disconnected', async () => {
      const { store, lifecycle, lobby, messages } = setup();
      const host = await createRoom(lobby);

      await disconnect(lobby, host);

      assert.equal(lifecycle.hasPendingCleanup(host.code), true);
      assert.match(messages.at(-1), /nobody connected, deleting in 600s/);
      mock.timers.tick(GRACE_MS - ONE_MS);
      await flush();
      assert.notEqual(await store.getRoom(host.code), null);
    });

    it('does not start while anyone is still connected', async () => {
      const { lifecycle, lobby } = setup();
      const host = await createRoom(lobby);
      await joinRoom(lobby, host.code);

      await disconnect(lobby, host);

      assert.equal(lifecycle.hasPendingCleanup(host.code), false);
    });

    it('runs only one timer per room', async () => {
      const { store, lifecycle, lobby, messages } = setup();
      const host = await createRoom(lobby);
      await disconnect(lobby, host);

      await lifecycle.syncRoom(await store.getRoom(host.code));

      const started = messages.filter((m) => m.includes('deleting in'));
      assert.equal(started.length, 1);
    });
  });

  describe('timer cancel', () => {
    it('cancels when a player reconnects before it ends', async () => {
      const { store, lifecycle, lobby, messages } = setup();
      const host = await createRoom(lobby);
      await disconnect(lobby, host);
      mock.timers.tick(HALF_GRACE_MS);

      const resumed = await lobby.resumeSession({
        sessionToken: host.sessionToken,
        socketId: 'socket-host-2',
      });

      assert.equal(resumed.ok, true);
      assert.equal(lifecycle.hasPendingCleanup(host.code), false);
      assert.match(messages.at(-1), /player back, cleanup cancelled/);
      mock.timers.tick(GRACE_MS);
      await flush();
      const room = await store.getRoom(host.code);
      assert.equal(room.players[0].name, 'Alice');
      assert.equal(room.players[0].connected, true);
    });

    it('cancels when a new player joins', async () => {
      const { store, lifecycle, lobby } = setup();
      const host = await createRoom(lobby);
      await disconnect(lobby, host);

      await joinRoom(lobby, host.code);

      assert.equal(lifecycle.hasPendingCleanup(host.code), false);
      mock.timers.tick(GRACE_MS);
      await flush();
      assert.notEqual(await store.getRoom(host.code), null);
    });
  });

  describe('timer expiry', () => {
    it('deletes the room when nobody returns in time', async () => {
      const { store, lifecycle, lobby, messages } = setup();
      const host = await createRoom(lobby);
      await disconnect(lobby, host);

      mock.timers.tick(GRACE_MS);
      await flush();

      assert.equal(await store.getRoom(host.code), null);
      assert.equal(lifecycle.hasPendingCleanup(host.code), false);
      assert.equal(
        messages.at(-1),
        `deleted ${host.code} (nobody returned within 600s)`,
      );
    });

    it('makes old session tokens fail cleanly', async () => {
      const { lobby } = setup();
      const host = await createRoom(lobby);
      await disconnect(lobby, host);
      mock.timers.tick(GRACE_MS);
      await flush();

      const resumed = await lobby.resumeSession({
        sessionToken: host.sessionToken,
        socketId: 'socket-host-2',
      });

      assert.deepEqual(resumed, {
        ok: false,
        error: LOBBY_ERRORS.SESSION_NOT_FOUND,
      });
    });

    it('frees the room code for a new room', async () => {
      const { store, lobby } = setup();
      const host = await createRoom(lobby);
      await disconnect(lobby, host);
      mock.timers.tick(GRACE_MS);
      await flush();

      const reused = await store.createRoom({
        code: host.code,
        hostId: 'new-host',
        createdAt: Date.now(),
        players: [],
      });

      assert.equal(reused?.code, host.code);
    });
  });

  it('logs nothing when no logger is given', async () => {
    const store = createMemoryRoomStore();
    const lifecycle = createRoomLifecycle(store, { graceMs: GRACE_MS });
    const lobby = createLobbyService(store, lifecycle);
    const host = await createRoom(lobby);

    await lobby.leaveRoom({ sessionToken: host.sessionToken });

    assert.equal(await store.getRoom(host.code), null);
  });
});
