/**
 * @file Generates short, easy-to-type room codes.
 * @author Kevin Tran
 * @version 1.0
 */

import { randomInt } from 'node:crypto';
import {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from '../../../shared/lobby.js';

/**
 * Builds a random room code. It may already be in use; the store rejects
 * duplicates and the caller tries again.
 *
 * @returns {string} A code such as "KXQT".
 */
export function generateRoomCode() {
  let code = '';
  for (let index = 0; index < ROOM_CODE_LENGTH; index += 1) {
    code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
  }
  return code;
}
