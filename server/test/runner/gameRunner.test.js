/**
 * @file Unit tests for the game runner: connection changes, leaving the
 * room, and Play Again, driven through the in-memory store with a stub
 * Socket.IO server. Uses node:test fake timers (setTimeout and Date), so
 * no test waits in real time. Rulebook "Lobby, disconnects, and joining".
 * @author Kevin Tran
 * @version 1.0
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { SERVER_EVENTS } from '../../../shared/events.js';
import { PHASES } from '../../../shared/game.js';
import { LOBBY_ERRORS } from '../../../shared/lobby.js';
import { VOTE_LOCK_SECONDS } from '../../src/game/constants.js';
import { createSeededRandom } from '../../src/game/random.js';
import { createLobbyService } from '../../src/lobby/lobbyService.js';
import { createRoomLifecycle } from '../../src/lobby/roomLifecycle.js';
import { createGameRunner } from '../../src/runner/gameRunner.js';
import { createMemoryRoomStore } from '../../src/store/memoryRoomStore.js';

const START = 10_000_000;
const SECOND = 1000;
const PHASE_SECONDS = 10;
const ROOM_CODE = 'ABCD';
const HOST_ID = 'p1';
const PLAYER_COUNT = 5;

/** Lets the async work started by a request or a fired timer finish. */
function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

/** Moves fake time forward and lets the runner react. */
async function wait(ms) {
  mock.timers.tick(ms);
  await flush();
}

/**
 * A runner over a fresh store, with a stub io that records every emit.
 *
 * @returns {object} { store, runner, emits }.
 */
function setup() {
  const store = createMemoryRoomStore();
  const emits = [];
  const io = {
    to: (target) => ({
      emit: (event, payload) => emits.push({ target, event, payload }),
    }),
  };
  const runner = createGameRunner({
    io,
    store,
    random: createSeededRandom(2),
    clock: () => Date.now(),
    phaseSeconds: {
      [PHASES.NIGHT]: PHASE_SECONDS,
      [PHASES.DAWN]: PHASE_SECONDS,
      [PHASES.DAY]: PHASE_SECONDS,
    },
  });
  return { store, runner, emits };
}

/** @returns {string} The socket id used for a player in these tests. */
function socketOf(playerId) {
  return `socket-${playerId}`;
}

/** Saves a room with players p1..pN, all connected; p1 hosts. */
async function createRoom(store, count = PLAYER_COUNT) {
  const players = Array.from({ length: count }, (_, i) => {
    const id = `p${i + 1}`;
    return {
      id,
      name: `Name ${id}`,
      sessionToken: `token-${id}`,
      socketId: socketOf(id),
      connected: true,
      joinedAt: START + i,
    };
  });
  return store.createRoom({
    code: ROOM_CODE,
    hostId: HOST_ID,
    createdAt: START,
    players,
    game: null,
  });
}

/** Marks a player offline in the store and tells the runner. */
async function disconnect(store, runner, playerId) {
  await store.updatePlayerConnection(ROOM_CODE, playerId, {
    connected: false,
    socketId: null,
  });
  await runner.syncPresence(ROOM_CODE);
}

/** @returns {Promise<object>} The room's current game. */
async function gameOf(store) {
  return (await store.getRoom(ROOM_CODE)).game;
}

/** @returns {object|null|undefined} The last view sent to a socket. */
function lastView(emits, socketId) {
  return emits.filter((emit) => emit.target === socketId
    && emit.event === SERVER_EVENTS.GAME_VIEW).at(-1)?.payload;
}

/** Runs the phase timers until the game reaches the Vote. */
async function runToVote(store) {
  while ((await gameOf(store)).phase !== PHASES.VOTE) {
    await wait(PHASE_SECONDS * SECOND);
  }
}

/** Every listed player casts the same ballot. */
async function castAll(runner, playerIds, ballot) {
  for (const playerId of playerIds) {
    const reply = await runner.vote({
      roomCode: ROOM_CODE,
      playerId,
      ballot,
    });
    assert.equal(reply.ok, true, `${playerId}: ${reply.error}`);
  }
}

/** Starts a game in a fresh 5-player room. */
async function startedGame() {
  const context = setup();
  await createRoom(context.store);
  const reply = await context.runner.startGame({
    roomCode: ROOM_CODE,
    playerId: HOST_ID,
  });
  assert.equal(reply.ok, true, reply.error);
  return context;
}

/** From a started game, the vote catches the Head: Game Over. */
async function catchTheHead(store, runner) {
  await runToVote(store);
  const game = await gameOf(store);
  const head = game.order.find((id) => game.players[id].isHead);
  await castAll(runner, game.order, { targetId: head });
  await wait(VOTE_LOCK_SECONDS * SECOND);
  assert.equal((await gameOf(store)).phase, PHASES.OVER);
}

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START });
});

afterEach(() => {
  mock.timers.reset();
});

describe('connection changes', () => {
  it('starts a game with someone offline and marks them disconnected',
    async () => {
      const { store, runner } = setup();
      await createRoom(store);
      await store.updatePlayerConnection(ROOM_CODE, 'p5', {
        connected: false,
        socketId: null,
      });
      const reply = await runner.startGame({
        roomCode: ROOM_CODE,
        playerId: HOST_ID,
      });
      assert.equal(reply.ok, true);
      const game = await gameOf(store);
      assert.equal(game.order.length, PLAYER_COUNT);
      assert.deepEqual(game.offlineIds, ['p5']);
      assert.equal(game.names.p5, 'Name p5');
    });

  it('starts the lock-in when the last player who hasn\'t voted drops',
    async () => {
      const { store, runner } = await startedGame();
      await runToVote(store);
      await castAll(runner, ['p1', 'p2', 'p3', 'p4'], { abstain: true });
      assert.equal((await gameOf(store)).vote.lockDeadline, null);

      await disconnect(store, runner, 'p5');
      const locked = await gameOf(store);
      assert.equal(locked.vote.lockDeadline,
        Date.now() + VOTE_LOCK_SECONDS * SECOND);

      await wait(VOTE_LOCK_SECONDS * SECOND);
      const after = await gameOf(store);
      assert.equal(after.phase, PHASES.NIGHT, 'vote closed on time');
      assert.equal(after.round, locked.round + 1);
    });

  it('sends a returning player their seat', async () => {
    const { store, runner, emits } = await startedGame();
    await disconnect(store, runner, 'p3');
    await store.updatePlayerConnection(ROOM_CODE, 'p3', {
      connected: true,
      socketId: 'socket-p3-again',
    });
    await runner.syncPresence(ROOM_CODE);
    const view = lastView(emits, 'socket-p3-again');
    assert.equal(view.me.id, 'p3');
    assert.equal(view.phase, PHASES.NIGHT);
    assert.deepEqual((await gameOf(store)).offlineIds, []);
  });

  it('sends a returning player a null view after Play Again', async () => {
    const { store, runner, emits } = await startedGame();
    await catchTheHead(store, runner);

    await disconnect(store, runner, 'p2');
    const again = await runner.playAgain({
      roomCode: ROOM_CODE,
      playerId: HOST_ID,
    });
    assert.equal(again.ok, true);
    await store.updatePlayerConnection(ROOM_CODE, 'p2', {
      connected: true,
      socketId: 'socket-p2-again',
    });
    await runner.syncPresence(ROOM_CODE);
    assert.equal(lastView(emits, 'socket-p2-again'), null);

    await wait(PHASE_SECONDS * SECOND * PLAYER_COUNT);
    assert.equal(await gameOf(store), null, 'no stray timer');
  });
});

describe('leaving the room', () => {
  it('keeps players in while the game runs; anyone can leave after',
    async () => {
      const { store, runner } = await startedGame();
      const lifecycle = createRoomLifecycle(store, { graceMs: SECOND });
      const lobby = createLobbyService(store, lifecycle);

      const during = await lobby.leaveRoom({ sessionToken: 'token-p2' });
      assert.equal(during.error, LOBBY_ERRORS.GAME_IN_PROGRESS);

      await catchTheHead(store, runner);
      const after = await lobby.leaveRoom({ sessionToken: 'token-p2' });
      assert.equal(after.ok, true);
      const room = await store.getRoom(ROOM_CODE);
      assert.equal(room.players.some((player) => player.id === 'p2'), false);
    });
});
