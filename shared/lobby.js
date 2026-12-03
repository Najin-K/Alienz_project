/**
 * @file Lobby limits, input clean-up, and error codes shared by the server
 * and the client. This is lobby plumbing only. Game rules belong in
 * server/src/game/.
 *
 * @version 1.0
 */

/**
 * Letters used in room codes. I, L, and O are left out because they are
 * easy to confuse with 1 and 0.
 */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ";

/** Number of letters in a room code. */
export const ROOM_CODE_LENGTH = 4;

/** Longest display name a player can pick. */
export const NAME_MAX_LENGTH = 16;

/**
 * Most spectators in one room. Spectators watch without playing and don't
 * count toward the game's 5 to 20 players (Kevin, 2026-12-01).
 */
export const MAX_SPECTATORS = 10;

/** Error codes returned in { ok: false, error } acknowledgements. */
export const LOBBY_ERRORS = Object.freeze({
  NAME_REQUIRED: "NAME_REQUIRED",
  NAME_TOO_LONG: "NAME_TOO_LONG",
  NAME_TAKEN: "NAME_TAKEN",
  ROOM_CODE_INVALID: "ROOM_CODE_INVALID",
  ROOM_NOT_FOUND: "ROOM_NOT_FOUND",
  ALREADY_IN_ROOM: "ALREADY_IN_ROOM",
  NOT_IN_ROOM: "NOT_IN_ROOM",
  SESSION_NOT_FOUND: "SESSION_NOT_FOUND",
  /** Joining or leaving while a game is running. */
  GAME_IN_PROGRESS: "GAME_IN_PROGRESS",
  /** The room already has MAX_SPECTATORS spectators. */
  SPECTATORS_FULL: "SPECTATORS_FULL",
  /** The host plays like everyone else (rulebook "Setup"). */
  HOST_CANNOT_SPECTATE: "HOST_CANNOT_SPECTATE",

  SERVER_ERROR: "SERVER_ERROR",
  /** Set by the client when the server does not answer in time. */
  SERVER_UNREACHABLE: "SERVER_UNREACHABLE",
});

const NOT_A_LETTER = /[^A-Z]/g;
const CONTROL_CHARACTERS = /\p{Cc}/gu;
const WHITESPACE_RUN = /\s+/g;

/**
 * Cleans up a typed room code: uppercase, letters only.
 *
 * @param {unknown} value Raw input.
 * @returns {string} The cleaned code, possibly empty.
 */
export function normalizeRoomCode(value) {
  return typeof value === "string"
    ? value.toUpperCase().replace(NOT_A_LETTER, "")
    : "";
}

/**
 * Checks that a cleaned room code has the right length and letters.
 *
 * @param {string} code A code from normalizeRoomCode.
 * @returns {boolean} True when the code could be a real room code.
 */
export function isRoomCodeFormat(code) {
  return (
    code.length === ROOM_CODE_LENGTH &&
    [...code].every((letter) => ROOM_CODE_ALPHABET.includes(letter))
  );
}

/**
 * Cleans up a typed display name: collapses runs of whitespace into one
 * space, drops control characters, and trims.
 *
 * @param {unknown} value Raw input.
 * @returns {string} The cleaned name, possibly empty.
 */
export function normalizeName(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value
    .replace(WHITESPACE_RUN, " ")
    .replace(CONTROL_CHARACTERS, "")
    .trim();
}
