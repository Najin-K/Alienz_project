/**
 * @file Player-facing text for every error code the server can send.
 *
 * @version 1.0
 */

import { GAME_ERRORS } from "../../shared/game.js";
import {
  LOBBY_ERRORS,
  MAX_SPECTATORS,
  NAME_MAX_LENGTH,

  ROOM_CODE_LENGTH,
} from "../../shared/lobby.js";

const MESSAGES = Object.freeze({
  [LOBBY_ERRORS.NAME_REQUIRED]: "Enter your name first.",
  [LOBBY_ERRORS.NAME_TOO_LONG]: `Names can be up to ${NAME_MAX_LENGTH} characters.`,
  [LOBBY_ERRORS.NAME_TAKEN]:
    "Someone in this room already has that name. Please choose a new name.",
  [LOBBY_ERRORS.ROOM_CODE_INVALID]: `Room codes are ${ROOM_CODE_LENGTH} letters.`,
  [LOBBY_ERRORS.ROOM_NOT_FOUND]:
    "No room has that code. Check it and try again.",
  [LOBBY_ERRORS.ALREADY_IN_ROOM]: "You are already in a room.",
  [LOBBY_ERRORS.NOT_IN_ROOM]: "You are not in a room.",
  [LOBBY_ERRORS.SESSION_NOT_FOUND]: "That room has closed.",
  [LOBBY_ERRORS.GAME_IN_PROGRESS]:
    "A game is in progress. You can join when it ends, or watch it as a " +
    "spectator.",
  [LOBBY_ERRORS.SPECTATORS_FULL]:
    `This room already has ${MAX_SPECTATORS} spectators.`,

  [LOBBY_ERRORS.HOST_CANNOT_SPECTATE]: "The host plays in every game.",
  [LOBBY_ERRORS.SERVER_UNREACHABLE]:
    "Can't reach the server. Check your Wi-Fi and try again.",
  [GAME_ERRORS.NOT_HOST]: "Only the host can do that.",
  [GAME_ERRORS.NOT_IN_GAME]: "There is no game running.",
  [GAME_ERRORS.ALREADY_IN_GAME]: "A game is already running.",
  [GAME_ERRORS.TOO_FEW_PLAYERS]: "Not enough players yet.",
  [GAME_ERRORS.TOO_MANY_PLAYERS]: "Too many players for one game.",
  [GAME_ERRORS.ROLE_SETUP_INVALID]: "That role setup isn't allowed.",
  [GAME_ERRORS.TOO_MANY_ROLES]:
    "More roles than players. Remove a role or add players.",
  [GAME_ERRORS.PAIRED_ROLES]:
    "The Hive Mind and Radio Operator must be picked together.",
  [GAME_ERRORS.ROLE_NOT_AVAILABLE]: "That role isn't playable yet.",
  [GAME_ERRORS.WRONG_PHASE]: "That isn't possible right now.",
  [GAME_ERRORS.INVALID_ACTION]: "That action isn't allowed.",
  [GAME_ERRORS.INVALID_TARGET]: "Pick one of the players shown.",
  [GAME_ERRORS.INVALID_ROLE_CHOICE]:
    "That role isn't available. Pick another one.",
  [GAME_ERRORS.MESSAGE_TOO_LONG]: "That message is too long.",
  [GAME_ERRORS.HYPNOTIZED]:
    "You are hypnotized. Your vote copies someone else's this round.",
  [GAME_ERRORS.CANNOT_KICK_SELF]: "You can't kick yourself.",
  [GAME_ERRORS.HOST_CANNOT_LEAVE]: "The host can't leave a game in progress.",
});
const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

/**
 * Turns an error code into text for the player.
 *
 * @param {string} code A LOBBY_ERRORS or GAME_ERRORS code.
 * @returns {string} A short message.
 */
export function errorMessage(code) {
  return MESSAGES[code] ?? FALLBACK_MESSAGE;
}
