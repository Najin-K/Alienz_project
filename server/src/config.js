/**
 * @file Server settings, read from environment variables. Each setting has
 * a named default that matches .env.example; an env var always wins.
 *
 * @version 1.0
 */

const DEFAULTS = Object.freeze({
  NODE_ENV: "development",
  HOST: "0.0.0.0",
  PORT: 3000,
  CLIENT_ORIGIN: "http://localhost:5173",
  /**
   * How long a room with players but nobody connected is kept before it is
   * deleted. Long enough for a whole table to lock their phones through a
   * Day discussion and come back.
   */
  ROOM_CLEANUP_GRACE_SECONDS: 600,
});

const MIN_PORT = 1;
const MAX_PORT = 65535;
const MIN_GRACE_SECONDS = 1;
/** One day. Also keeps timers under setTimeout's ~24.8-day limit. */
const MAX_GRACE_SECONDS = 86400;
const MS_PER_SECOND = 1000;
/** Dev-only phase length override range, in seconds. */
const MIN_DEV_PHASE_SECONDS = 1;
const MAX_DEV_PHASE_SECONDS = 3600;
const WHOLE_NUMBER = /^\d+$/;
const LIST_SEPARATOR = ",";
const PRODUCTION = "production";
const DEVELOPMENT = "development";

/**
 * Reads a whole number from an env var.
 *
 * @param {string} name Env var name, for the error message.
 * @param {string|undefined} value Raw env value.
 * @param {number} fallback Value to use when the var is unset or empty.
 * @param {number} min Smallest allowed value.
 * @param {number} max Largest allowed value.
 * @returns {number} The value.
 * @throws {Error} When the var is set to something out of range.
 */
function readInteger(name, value, fallback, min, max) {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }
  const number = Number(value.trim());
  if (!WHOLE_NUMBER.test(value.trim()) || number < min || number > max) {
    throw new Error(
      `${name} must be a whole number from ${min} to ${max}, ` +
        `got "${value}".`,
    );
  }
  return number;
}

/**
 * Splits a comma-separated env var into trimmed, non-empty entries.
 *
 * @param {string} value Raw env value.
 * @returns {string[]} The entries.
 */
function readList(value) {
  return value
    .split(LIST_SEPARATOR)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

const env = process.env;
const nodeEnv = env.NODE_ENV || DEFAULTS.NODE_ENV;
/**
 * Dev tools only turn on when NODE_ENV is explicitly "development", never
 * from the default, so a server started without settings stays safe.
 */
const devTools = env.NODE_ENV === DEVELOPMENT;

/** Frozen server settings. */
export const config = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === PRODUCTION,
  devTools,
  /**
   * Dev only: every timed phase lasts this many seconds instead of the
   * rulebook value, for quick solo testing. Ignored outside development.
   */
  devPhaseSeconds: devTools
    ? readInteger(
        "DEV_PHASE_SECONDS",
        env.DEV_PHASE_SECONDS,
        null,
        MIN_DEV_PHASE_SECONDS,
        MAX_DEV_PHASE_SECONDS,
      )
    : null,
  host: env.HOST || DEFAULTS.HOST,
  port: readInteger("PORT", env.PORT, DEFAULTS.PORT, MIN_PORT, MAX_PORT),
  clientOrigins: Object.freeze(
    readList(env.CLIENT_ORIGIN || DEFAULTS.CLIENT_ORIGIN),
  ),
  roomCleanupGraceMs:
    MS_PER_SECOND *
    readInteger(
      "ROOM_CLEANUP_GRACE_SECONDS",
      env.ROOM_CLEANUP_GRACE_SECONDS,
      DEFAULTS.ROOM_CLEANUP_GRACE_SECONDS,
      MIN_GRACE_SECONDS,
      MAX_GRACE_SECONDS,
    ),
});
