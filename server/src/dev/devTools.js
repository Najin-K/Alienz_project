/**
 * @file Dev-only test helpers so one person can test a whole game. Only
 * created when NODE_ENV=development (see index.js); production never
 * builds or wires them.
 * - Bot players to fill a lobby.
 * - Bots that act on their own: their first night choice, and at Vote
 *   they copy the host's ballot (Abstain until the host votes).
 * - A list of everyone's role.
 *
 * @version 1.0
 */

import { randomUUID } from "node:crypto";
import { PHASES } from "../../../shared/game.js";
import { LOBBY_ERRORS } from "../../../shared/lobby.js";
import { MAX_PLAYERS, MIN_PLAYERS } from "../game/constants.js";
import {
  castVote,
  getNightPrompt,
  isInGame,
  submitNightAction,
} from "../game/engine.js";
import { getRole } from "../game/roles.js";

const BOT_NAME_PREFIX = "Bot ";
const FIRST_BOT_NUMBER = 1;

/**
 * @param {string} error Error code.
 * @returns {{ ok: false, error: string }} A failed result.
 */
function fail(error) {
  return { ok: false, error };
}

/**
 * Creates the dev tools.
 *
 * @param {object} options Options.
 * @param {import('../store/roomStore.js').RoomStore} options.store Rooms.
 * @returns {object} Dev operations.
 */
export function createDevTools({ store }) {
  /**
   * Adds bot players to a lobby: `count` of them, or enough to reach the
   * minimum player count. Never past the maximum.
   *
   * @param {{ roomCode: string, count?: number }} request Request.
   * @returns {Promise<object>} { ok, room }.
   */
  async function addBots({ roomCode, count }) {
    const room = await store.getRoom(roomCode);
    if (!room) {
      return fail(LOBBY_ERRORS.NOT_IN_ROOM);
    }
    if (room.game) {
      return fail(LOBBY_ERRORS.GAME_IN_PROGRESS);
    }
    // Spectators don't play, so they don't count toward the limits.
    const playing = room.players.filter((player) => !player.spectator).length;
    const wanted =
      Number.isInteger(count) && count > 0 ? count : MIN_PLAYERS - playing;
    const toAdd = Math.min(wanted, MAX_PLAYERS - playing);

    const taken = new Set(room.players.map((p) => p.name.toLowerCase()));
    let latest = room;
    let number = FIRST_BOT_NUMBER;
    for (let added = 0; added < toAdd; added += 1) {
      while (taken.has(`${BOT_NAME_PREFIX}${number}`.toLowerCase())) {
        number += 1;
      }
      const name = `${BOT_NAME_PREFIX}${number}`;
      taken.add(name.toLowerCase());
      latest =
        (await store.addPlayer(roomCode, {
          id: randomUUID(),
          name,
          sessionToken: randomUUID(),
          socketId: null,
          connected: true,
          joinedAt: Date.now(),
          isBot: true,
        })) ?? latest;
    }
    return { ok: true, room: latest };
  }

  /**
   * Lets every bot act in the current phase: its first night choice at
   * Night; at Vote, Abstain until the host votes, then the host's vote.
   * Pure; the runner calls it after each change.
   *
   * @param {object} game Game.
   * @param {import('../store/roomStore.js').Room} room Room.
   * @param {number} now Current time (epoch ms).
   * @returns {object} The game after the bots acted.
   */
  function autoPlay(game, room, now) {
    let current = game;
    for (const bot of room.players.filter((player) => player.isBot)) {
      if (!isInGame(current, bot.id)) {
        continue;
      }
      let result = null;
      if (current.phase === PHASES.NIGHT && !current.night.actions[bot.id]) {
        // Pick the first choice(s). A bot Head abducts the first human;
        // a bot Hunter never sets the trap, so games keep going.
        const prompt = getNightPrompt(current, bot.id);
        result = submitNightAction(current, bot.id, {
          kind: prompt.kind,
          targetIds: prompt.targetIds.slice(0, prompt.exactTargets ?? 1),
          set: false,
        });
      } else if (current.phase === PHASES.VOTE) {
        // Abstain until the host votes, then copy the host's ballot, so
        // one tester can steer the result.
        const wanted = current.vote.ballots[room.hostId] ?? { abstain: true };
        const mine = current.vote.ballots[bot.id];
        if (JSON.stringify(mine) !== JSON.stringify(wanted)) {
          result = castVote(current, bot.id, wanted, now);
        }
      }
      if (result?.game) {
        current = result.game;
      }
    }
    return current;
  }

  /**
   * Everyone's role, for testing.
   *
   * @param {{ roomCode: string }} request Request.
   * @returns {Promise<object>} { ok, roles: [{ name, role, team, isHead }] }.
   */
  async function revealRoles({ roomCode }) {
    const room = await store.getRoom(roomCode);
    if (!room?.game) {
      return { ok: true, roles: [] };
    }
    const roles = room.game.order.map((id) => {
      const player = room.game.players[id];
      return {
        name: room.players.find((entry) => entry.id === id)?.name ?? "",
        role: getRole(player.role).name,
        team: player.team,
        isHead: player.isHead,
      };
    });
    return { ok: true, roles };
  }

  return { addBots, autoPlay, revealRoles };
}
