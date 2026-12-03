/**
 * @file Unit tests for spectators in the lobby and the game runner:
 * joining as a spectator (also mid-game), the spectator cap, the host
 * always playing, Start counting players only, and each socket getting
 * the right view. Uses node:test fake timers so no test waits.
 *
 * @version 1.0
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { SERVER_EVENTS } from "../../../shared/events.js";
import { GAME_ERRORS, PHASES } from "../../../shared/game.js";
import { LOBBY_ERRORS, MAX_SPECTATORS } from "../../../shared/lobby.js";
import { createSeededRandom } from "../../src/game/random.js";
import { createLobbyService } from "../../src/lobby/lobbyService.js";
import { createRoomLifecycle } from "../../src/lobby/roomLifecycle.js";
import { createGameRunner } from "../../src/runner/gameRunner.js";
import { createMemoryRoomStore } from "../../src/store/memoryRoomStore.js";

const START = 20_000_000;
const GRACE_MS = 60_000;
const PHASE_SECONDS = 10;
const PLAYER_COUNT = 5;

/** Store, lobby service, and runner with a stub io that records emits. */
function setup() {
  const store = createMemoryRoomStore();
  const lifecycle = createRoomLifecycle(store, {
    graceMs: GRACE_MS,
    log: () => {},
  });
  const lobby = createLobbyService(store, lifecycle);
  const emits = [];
  const io = {
    to: (target) => ({
      emit: (event, payload) => emits.push({ target, event, payload }),
    }),
  };
  const runner = createGameRunner({
    io,
    store,
    random: createSeededRandom(4),
    clock: () => Date.now(),
    phaseSeconds: {
      [PHASES.NIGHT]: PHASE_SECONDS,
      [PHASES.DAWN]: PHASE_SECONDS,
      [PHASES.DAY]: PHASE_SECONDS,
    },
  });
  return { store, lobby, runner, emits };
}

/**
 * A room with a host and `count - 1` more players, all connected.
 *
 * @returns {Promise<{ code: string, hostId: string, ids: string[] }>}
 */
async function roomWithPlayers(lobby, count = PLAYER_COUNT) {
  const host = await lobby.createRoom({ name: "Host", socketId: "s-host" });
  const ids = [host.playerId];
  for (let i = 1; i < count; i += 1) {
    const joined = await lobby.joinRoom({
      roomCode: host.room.code,
      name: `Player ${i}`,
      socketId: `s-player-${i}`,
    });
    assert.equal(joined.ok, true, joined.error);
    ids.push(joined.playerId);
  }
  return { code: host.room.code, hostId: host.playerId, ids };
}

/** Joins as a spectator; returns the join result. */
function watch(lobby, code, name, socketId = `s-${name}`) {
  return lobby.joinRoom({ roomCode: code, name, socketId, spectate: true });
}

/** @returns {object[]} Every game view sent to one socket. */
function viewsTo(emits, socketId) {
  return emits
    .filter((e) => e.target === socketId && e.event === SERVER_EVENTS.GAME_VIEW)
    .map((e) => e.payload);
}

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: START });
});

afterEach(() => {
  mock.timers.reset();
});

describe("spectators in the lobby", () => {
  it("joins as a spectator and isn't counted for Start", async () => {
    const { lobby, store } = setup();
    const { code } = await roomWithPlayers(lobby, PLAYER_COUNT - 1);
    const joined = await watch(lobby, code, "Watcher");
    assert.equal(joined.ok, true);

    const room = await store.getRoom(code);
    const view = lobby.toPublicLobby(room);
    assert.equal(view.players.length, PLAYER_COUNT);
    assert.equal(view.players.at(-1).spectator, true);
    assert.equal(view.startCheck.error, GAME_ERRORS.TOO_FEW_PLAYERS);
    assert.equal(view.maxSpectators, MAX_SPECTATORS);
  });

  it("switches between watching and playing, never the host", async () => {
    const { lobby, store } = setup();
    const { code, hostId, ids } = await roomWithPlayers(lobby);
    const player = ids[1];

    const hostTry = await lobby.setSpectator({
      roomCode: code,
      playerId: hostId,
      spectate: true,
    });
    assert.equal(hostTry.error, LOBBY_ERRORS.HOST_CANNOT_SPECTATE);

    const on = await lobby.setSpectator({
      roomCode: code,
      playerId: player,
      spectate: true,
    });
    assert.equal(on.ok, true);
    let view = lobby.toPublicLobby(await store.getRoom(code));
    assert.equal(view.startCheck.error, GAME_ERRORS.TOO_FEW_PLAYERS);

    await lobby.setSpectator({
      roomCode: code,
      playerId: player,
      spectate: false,
    });
    view = lobby.toPublicLobby(await store.getRoom(code));
    assert.equal(view.startCheck.error, null);
  });

  it("allows at most MAX_SPECTATORS spectators", async () => {
    const { lobby } = setup();
    const { code, ids } = await roomWithPlayers(lobby);
    for (let i = 0; i < MAX_SPECTATORS; i += 1) {
      assert.equal((await watch(lobby, code, `W${i}`)).ok, true);
    }
    const extra = await watch(lobby, code, "One too many");
    assert.equal(extra.error, LOBBY_ERRORS.SPECTATORS_FULL);
    const toggle = await lobby.setSpectator({
      roomCode: code,
      playerId: ids[1],
      spectate: true,
    });
    assert.equal(toggle.error, LOBBY_ERRORS.SPECTATORS_FULL);
  });

  it("hands host to a player, not an earlier spectator", async () => {
    const { lobby, store } = setup();
    const host = await lobby.createRoom({ name: "Host", socketId: "s-h" });
    const code = host.room.code;
    const spectator = await watch(lobby, code, "Watcher");
    const player = await lobby.joinRoom({
      roomCode: code,
      name: "Player",
      socketId: "s-p",
    });
    await lobby.leaveRoom({ sessionToken: host.sessionToken });
    assert.equal((await store.getRoom(code)).hostId, player.playerId);

    // With only a spectator left, they become host and play.
    await lobby.leaveRoom({ sessionToken: player.sessionToken });
    const room = await store.getRoom(code);
    assert.equal(room.hostId, spectator.playerId);
    assert.equal(room.players[0].spectator, false);
  });
});

describe("spectators in a game", () => {
  it("deals in players only and sends each socket the right view", async () => {
    const { lobby, store, runner, emits } = setup();
    const { code, hostId, ids } = await roomWithPlayers(lobby);
    const spectator = await watch(lobby, code, "Watcher", "s-watch");
    const reply = await runner.startGame({ roomCode: code, playerId: hostId });
    assert.equal(reply.ok, true, reply.error);

    const game = (await store.getRoom(code)).game;
    assert.deepEqual(game.order, ids);
    assert.equal(game.players[spectator.playerId], undefined);

    const [spectatorView] = viewsTo(emits, "s-watch");
    assert.equal(spectatorView.spectator, true);
    assert.equal(spectatorView.players.length, PLAYER_COUNT);
    assert.equal(
      spectatorView.players.filter((p) => p.isHead).length,
      1,
    );
    for (const socketId of ["s-host", "s-player-1", "s-player-2"]) {
      const views = viewsTo(emits, socketId);
      assert.ok(views.length > 0);
      assert.ok(views.every((view) => !view.spectator));
    }
  });

  it("lets a spectator join mid-game, but not a player", async () => {
    const { lobby, runner, emits } = setup();
    const { code, hostId } = await roomWithPlayers(lobby);
    await runner.startGame({ roomCode: code, playerId: hostId });

    const late = await lobby.joinRoom({
      roomCode: code,
      name: "Late",
      socketId: "s-late",
    });
    assert.equal(late.error, LOBBY_ERRORS.GAME_IN_PROGRESS);

    const watcher = await watch(lobby, code, "Watcher", "s-watch");
    assert.equal(watcher.ok, true);
    await runner.syncPresence(code);
    const view = viewsTo(emits, "s-watch").at(-1);
    assert.equal(view.spectator, true);
    assert.equal(view.phase, PHASES.NIGHT);

    const toggle = await lobby.setSpectator({
      roomCode: code,
      playerId: watcher.playerId,
      spectate: false,
    });
    assert.equal(toggle.error, LOBBY_ERRORS.GAME_IN_PROGRESS);
  });

  it("lets a spectator leave the room during a game", async () => {
    const { lobby, runner } = setup();
    const { code, hostId } = await roomWithPlayers(lobby);
    const watcher = await watch(lobby, code, "Watcher");
    await runner.startGame({ roomCode: code, playerId: hostId });
    const left = await lobby.leaveRoom({ sessionToken: watcher.sessionToken });
    assert.equal(left.ok, true);
  });
});
