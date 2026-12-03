/**
 * @file Unit tests for the game runner: connection changes, kicks and
 * leaves, and Play Again, driven through the in-memory store with a stub
 * Socket.IO server. Uses node:test fake timers (setTimeout and Date), so
 * no test waits in real time. Rulebook "Lobby, disconnects, and joining".
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { SERVER_EVENTS } from "../../../shared/events.js";
import { GAME_ERRORS, OUTCOME_REASONS, PHASES } from "../../../shared/game.js";
import { LOBBY_ERRORS } from "../../../shared/lobby.js";
import { VOTE_LOCK_SECONDS } from "../../src/game/constants.js";
import { createSeededRandom } from "../../src/game/random.js";
import { createLobbyService } from "../../src/lobby/lobbyService.js";
import { createRoomLifecycle } from "../../src/lobby/roomLifecycle.js";
import { createGameRunner } from "../../src/runner/gameRunner.js";
import { createMemoryRoomStore } from "../../src/store/memoryRoomStore.js";

const START = 10_000_000;
const SECOND = 1000;
const PHASE_SECONDS = 10;
const ROOM_CODE = "ABCD";
const HOST_ID = "p1";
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
 * @returns {object} { store, runner, emits, ended } where `ended` lists
 *   the rooms passed to onGameEnded.
 */
function setup() {
  const store = createMemoryRoomStore();
  const emits = [];
  const ended = [];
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
    onGameEnded: (room) => ended.push(room),
  });
  return { store, runner, emits, ended };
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
    members: players,
    roleSetup: {},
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
  return emits
    .filter(
      (emit) =>
        emit.target === socketId && emit.event === SERVER_EVENTS.GAME_VIEW,
    )
    .at(-1)?.payload;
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

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: START });
});

afterEach(() => {
  mock.timers.reset();
});

describe("connection changes", () => {
  it("starts a game with someone offline and marks them disconnected", async () => {
    const { store, runner } = setup();
    await createRoom(store);
    await store.updatePlayerConnection(ROOM_CODE, "p5", {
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
    assert.deepEqual(game.offlineIds, ["p5"]);
    assert.equal(game.names.p5, "Name p5");
  });

  it("starts the lock-in when the last player who hasn't voted drops", async () => {
    const { store, runner } = await startedGame();
    await runToVote(store);
    await castAll(runner, ["p1", "p2", "p3", "p4"], { abstain: true });
    assert.equal((await gameOf(store)).vote.lockDeadline, null);

    await disconnect(store, runner, "p5");
    const locked = await gameOf(store);
    assert.equal(
      locked.vote.lockDeadline,
      Date.now() + VOTE_LOCK_SECONDS * SECOND,
    );

    await wait(VOTE_LOCK_SECONDS * SECOND);
    const after = await gameOf(store);
    assert.equal(after.phase, PHASES.NIGHT, "vote closed on time");
    assert.equal(after.round, locked.round + 1);
  });

  it("sends a returning player their seat", async () => {
    const { store, runner, emits } = await startedGame();
    await disconnect(store, runner, "p3");
    await store.updatePlayerConnection(ROOM_CODE, "p3", {
      connected: true,
      socketId: "socket-p3-again",
    });
    await runner.syncPresence(ROOM_CODE);
    const view = lastView(emits, "socket-p3-again");
    assert.equal(view.me.id, "p3");
    assert.equal(view.phase, PHASES.NIGHT);
    assert.deepEqual((await gameOf(store)).offlineIds, []);
  });

  it("sends a returning player a null view after Play Again", async () => {
    const { store, runner, emits } = await startedGame();
    await runToVote(store);
    const game = await gameOf(store);
    const head = game.order.find((id) => game.players[id].isHead);
    await castAll(runner, game.order, { targetId: head });
    await wait(VOTE_LOCK_SECONDS * SECOND);
    assert.equal((await gameOf(store)).phase, PHASES.OVER);

    await disconnect(store, runner, "p2");
    const again = await runner.playAgain({
      roomCode: ROOM_CODE,
      playerId: HOST_ID,
    });
    assert.equal(again.ok, true);
    await store.updatePlayerConnection(ROOM_CODE, "p2", {
      connected: true,
      socketId: "socket-p2-again",
    });
    await runner.syncPresence(ROOM_CODE);
    assert.equal(lastView(emits, "socket-p2-again"), null);

    await wait(PHASE_SECONDS * SECOND * PLAYER_COUNT);
    assert.equal(await gameOf(store), null, "no stray timer");
  });
});

/** @returns {string} The Head's id. */
function headOf(game) {
  return game.order.find((id) => game.players[id].isHead);
}

/** @returns {string} A player in the game who is not the host or Head. */
function bystanderOf(game, ...skip) {
  return game.order.find(
    (id) => id !== HOST_ID && !game.players[id].isHead && !skip.includes(id),
  );
}

/**
 * Starts a game whose host is not the Head, so the host can kick the Head.
 *
 * @returns {Promise<object>} The setup plus hostId and headId.
 */
async function startedGameWithHost() {
  const context = await startedGame();
  const game = await gameOf(context.store);
  const headId = headOf(game);
  let hostId = HOST_ID;
  if (headId === HOST_ID) {
    hostId = bystanderOf(game);
    await context.store.setHost(ROOM_CODE, hostId);
  }
  return { ...context, hostId, headId };
}

/** @returns {string[]} Announcement texts in a view. */
function announcementsIn(view) {
  return view.announcements.map((entry) => entry.text);
}

describe("kicking and leaving", () => {
  it("lets only the host kick, never themselves", async () => {
    const { store, runner } = await startedGame();
    const game = await gameOf(store);
    const targetId = bystanderOf(game);
    const otherId = bystanderOf(game, targetId);
    const byOther = await runner.kickPlayer({
      roomCode: ROOM_CODE,
      playerId: otherId,
      targetId,
    });
    assert.equal(byOther.error, GAME_ERRORS.NOT_HOST);
    const self = await runner.kickPlayer({
      roomCode: ROOM_CODE,
      playerId: HOST_ID,
      targetId: HOST_ID,
    });
    assert.equal(self.error, GAME_ERRORS.CANNOT_KICK_SELF);
    assert.equal((await gameOf(store)).order.length, PLAYER_COUNT);
  });

  it("sends a kicked player to the lobby and tells everyone else", async () => {
    const { store, runner, emits } = await startedGame();
    const game = await gameOf(store);
    const targetId = bystanderOf(game);
    const otherId = bystanderOf(game, targetId);
    const reply = await runner.kickPlayer({
      roomCode: ROOM_CODE,
      playerId: HOST_ID,
      targetId,
    });
    assert.deepEqual(reply, { ok: true });

    const room = await store.getRoom(ROOM_CODE);
    assert.ok(
      room.members.some((player) => player.id === targetId),
      "still in the room",
    );
    assert.equal(room.game.order.includes(targetId), false);
    assert.equal(lastView(emits, socketOf(targetId)), null);
    assert.deepEqual(announcementsIn(lastView(emits, socketOf(otherId))), [
      `The host kicked Name ${targetId} from the game.`,
    ]);

    // Coming back later still lands them in the lobby.
    await disconnect(store, runner, targetId);
    await store.updatePlayerConnection(ROOM_CODE, targetId, {
      connected: true,
      socketId: "socket-again",
    });
    await runner.syncPresence(ROOM_CODE);
    assert.equal(lastView(emits, "socket-again"), null);
  });

  it("lets a player leave the game, but not the host", async () => {
    const { store, runner, emits } = await startedGame();
    const game = await gameOf(store);
    const leaverId = bystanderOf(game);
    const left = await runner.leaveGame({
      roomCode: ROOM_CODE,
      playerId: leaverId,
    });
    assert.deepEqual(left, { ok: true });
    assert.equal(lastView(emits, socketOf(leaverId)), null);
    assert.deepEqual(announcementsIn(lastView(emits, socketOf(HOST_ID))), [
      `Name ${leaverId} left the game.`,
    ]);

    const host = await runner.leaveGame({
      roomCode: ROOM_CODE,
      playerId: HOST_ID,
    });
    assert.equal(host.error, GAME_ERRORS.HOST_CANNOT_LEAVE);
  });

  it("lets nobody kick while the host is offline; the game goes on", async () => {
    const { store, runner } = await startedGame();
    const game = await gameOf(store);
    const targetId = bystanderOf(game);
    const otherId = bystanderOf(game, targetId);
    await disconnect(store, runner, HOST_ID);
    const reply = await runner.kickPlayer({
      roomCode: ROOM_CODE,
      playerId: otherId,
      targetId,
    });
    assert.equal(reply.error, GAME_ERRORS.NOT_HOST);
    assert.equal((await store.getRoom(ROOM_CODE)).hostId, HOST_ID);
    await wait(PHASE_SECONDS * SECOND);
    assert.equal((await gameOf(store)).phase, PHASES.DAWN);
  });

  it("ends the game when the Head is kicked and tells the lobby", async () => {
    const { store, runner, ended, hostId, headId } =
      await startedGameWithHost();
    const reply = await runner.kickPlayer({
      roomCode: ROOM_CODE,
      playerId: hostId,
      targetId: headId,
    });
    assert.equal(reply.ok, true);
    const game = await gameOf(store);
    assert.equal(game.phase, PHASES.OVER);
    assert.equal(game.outcome.reason, OUTCOME_REASONS.HEAD_LEFT);
    assert.equal(game.outcome.winner, null);
    assert.equal(ended.length, 1);

    const again = await runner.kickPlayer({
      roomCode: ROOM_CODE,
      playerId: hostId,
      targetId: bystanderOf(game, hostId),
    });
    assert.equal(again.error, GAME_ERRORS.WRONG_PHASE, "not at Game Over");
  });

  it("puts kicked players in the next game after Play Again", async () => {
    const { store, runner, hostId, headId } = await startedGameWithHost();
    const targetId = bystanderOf(await gameOf(store), hostId);
    await runner.kickPlayer({
      roomCode: ROOM_CODE,
      playerId: hostId,
      targetId,
    });
    await runner.kickPlayer({
      roomCode: ROOM_CODE,
      playerId: hostId,
      targetId: headId,
    });
    assert.equal(
      (
        await runner.playAgain({
          roomCode: ROOM_CODE,
          playerId: hostId,
        })
      ).ok,
      true,
    );
    assert.equal(await gameOf(store), null);
    assert.equal(
      (
        await runner.startGame({
          roomCode: ROOM_CODE,
          playerId: hostId,
        })
      ).ok,
      true,
    );
    const next = await gameOf(store);
    assert.equal(next.order.length, PLAYER_COUNT);
    assert.ok(next.order.includes(targetId));
    assert.deepEqual(next.departures, []);
  });

  it("lets a waiting player leave the room, but not one in the game", async () => {
    const { store, runner } = await startedGame();
    const lifecycle = createRoomLifecycle(store, { graceMs: SECOND });
    const lobby = createLobbyService(store, lifecycle);
    const game = await gameOf(store);
    const targetId = bystanderOf(game);
    const playingId = bystanderOf(game, targetId);
    await runner.kickPlayer({
      roomCode: ROOM_CODE,
      playerId: HOST_ID,
      targetId,
    });

    const playing = await lobby.leaveRoom({
      sessionToken: `token-${playingId}`,
    });
    assert.equal(playing.error, LOBBY_ERRORS.GAME_IN_PROGRESS);
    const waiting = await lobby.leaveRoom({
      sessionToken: `token-${targetId}`,
    });
    assert.equal(waiting.ok, true);
    const room = await store.getRoom(ROOM_CODE);
    assert.equal(
      room.members.some((player) => player.id === targetId),
      false,
    );
  });
});

describe("dev skip phase", () => {
  it("lets only the host skip, and times the next phase from the skip", async () => {
    const { store, runner } = await startedGame();
    const otherId = bystanderOf(await gameOf(store));
    const byOther = await runner.hostSkipPhase({
      roomCode: ROOM_CODE,
      playerId: otherId,
    });
    assert.equal(byOther.error, GAME_ERRORS.NOT_HOST);
    assert.equal((await gameOf(store)).phase, PHASES.NIGHT);

    await wait(4 * SECOND);
    const reply = await runner.hostSkipPhase({
      roomCode: ROOM_CODE,
      playerId: HOST_ID,
    });
    assert.deepEqual(reply, { ok: true });
    assert.equal((await gameOf(store)).phase, PHASES.DAWN);
    await wait(PHASE_SECONDS * SECOND - 1);
    assert.equal((await gameOf(store)).phase, PHASES.DAWN);
    await wait(1);
    assert.equal((await gameOf(store)).phase, PHASES.DAY);
  });
});
