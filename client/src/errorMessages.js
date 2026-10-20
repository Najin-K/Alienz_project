/**
 * @file Player-facing text for every error code the server can send.
 * @author Kevin Tran
 * @version 1.0
 */

import { GAME_ERRORS } from '../../shared/game.js';
import {
  LOBBY_ERRORS,
  NAME_MAX_LENGTH,
  ROOM_CODE_LENGTH,
} from '../../shared/lobby.js';

const MESSAGES = Object.freeze({
  [LOBBY_ERRORS.NAME_REQUIRED]: 'Enter your name first.',
  [LOBBY_ERRORS.NAME_TOO_LONG]:
    `Names can be up to ${NAME_MAX_LENGTH} characters.`,
  [LOBBY_ERRORS.NAME_TAKEN]:
    'Someone in this room already has that name. Please choose a new name.',
  [LOBBY_ERRORS.ROOM_CODE_INVALID]:
    `Room codes are ${ROOM_CODE_LENGTH} letters.`,
  [LOBBY_ERRORS.ROOM_NOT_FOUND]:
    'No room has that code. Check it and try again.',
  [LOBBY_ERRORS.ALREADY_IN_ROOM]: 'You are already in a room.',
  [LOBBY_ERRORS.NOT_IN_ROOM]: 'You are not in a room.',
  [LOBBY_ERRORS.SESSION_NOT_FOUND]: 'That room has closed.',
  [LOBBY_ERRORS.GAME_IN_PROGRESS]:
    'A game is in progress. You can join when it ends.',
  [LOBBY_ERRORS.SERVER_UNREACHABLE]:
    'Can\'t reach the server. Check your Wi-Fi and try again.',
  [GAME_ERRORS.NOT_HOST]: 'Only the host can do that.',
  [GAME_ERRORS.NOT_IN_GAME]: 'There is no game running.',
  [GAME_ERRORS.ALREADY_IN_GAME]: 'A game is already running.',
  [GAME_ERRORS.TOO_FEW_PLAYERS]: 'Not enough players yet.',
  [GAME_ERRORS.TOO_MANY_PLAYERS]: 'Too many players for one game.',
  [GAME_ERRORS.WRONG_PHASE]: 'That isn\'t possible right now.',
  [GAME_ERRORS.INVALID_ACTION]: 'That action isn\'t allowed.',
  [GAME_ERRORS.INVALID_TARGET]: 'Pick one of the players shown.',
});
const FALLBACK_MESSAGE = 'Something went wrong. Please try again.';

/**
 * Turns an error code into text for the player.
 *
 * @param {string} code A LOBBY_ERRORS or GAME_ERRORS code.
 * @returns {string} A short message.
 */
export function errorMessage(code) {
  return MESSAGES[code] ?? FALLBACK_MESSAGE;
}
