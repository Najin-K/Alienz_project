/**
 * @file Rule values. Every number here comes from the rulebook (Alienz
 * Master Rules, in the context folder); each comment names the section.
 * Change a value here, never inline in game code.
 *
 * @version 1.0
 */

/** Fewest players in a game. Rulebook "Setup". */
export const MIN_PLAYERS = 5;

/** Most players in a game. Rulebook "Setup". */
export const MAX_PLAYERS = 20;

/** Night length in seconds; always runs in full. "Tunable variables". */
export const NIGHT_SECONDS = 45;

/**
 * Dawn length in seconds. "Round structure" gives Dawn a tunable length
 * but no value; 15 was agreed with Kevin (2026-10-12, Rule Question 5).
 */
export const DAWN_SECONDS = 15;

/** Day discussion length in seconds. "Tunable variables". */
export const DISCUSSION_SECONDS = 180;

/** Lock-in after the last ballot, in seconds. "Tunable variables". */
export const VOTE_LOCK_SECONDS = 5;

/** Rounds added past the nights aliens need. "Tunable variables". */
export const ROUND_LIMIT_BUFFER = 3;

/**
 * Lobbies this size or smaller abduct every other night, starting with
 * Night 1. "Conversion, curing, and role changes" and "Tunable variables"
 * (abductionInterval).
 */
export const EVERY_OTHER_NIGHT_MAX_PLAYERS = 6;

/** Nights between abduction nights in small lobbies (2 = every other). */
export const SMALL_LOBBY_ABDUCTION_INTERVAL = 2;

/** Nights between abduction nights otherwise (1 = every night). */
export const ABDUCTION_INTERVAL = 1;

/**
 * Lobbies this size or larger abduct two players per abduction night.
 * "Tunable variables" (abductionsPerNight).
 */
export const TWO_ABDUCTIONS_MIN_PLAYERS = 16;

/** Players the Head may abduct per abduction night in large lobbies. */
export const LARGE_LOBBY_ABDUCTIONS = 2;

/** Players the Head may abduct per abduction night otherwise. */
export const ABDUCTIONS_PER_NIGHT = 1;

/** Number of aliens a game starts with: the Head. "Setup" (Dealing). */
export const STARTING_ALIENS = 1;

/** Players a Conspiracy Theorist checks each night. "Conspiracy Theorist". */
export const CONSPIRACY_PICKS = 3;

/** Hive Mind message length. "Tunable variables". */
export const HIVE_MIND_CHAR_LIMIT = 100;

/** Share of letters blacked out for the Radio Operator, in percent. */
export const RADIO_STATIC_PERCENT = 20;

/** Nights until an egg hatches. "Tunable variables". */
export const INCUBATION_NIGHTS = 2;

/** Rounds a cured player can't be abducted. "Tunable variables". */
export const CURED_SAFE_ROUNDS = 1;

/** Nights in a row the Tinfoil Hatter can pick one player. */
export const HATTER_MAX_REPEAT = 2;

/** Nights in a row the Doctor can heal one player. */
export const DOCTOR_MAX_REPEAT = 1;

/** Nights in a row the Jammer can pick one player. */
export const JAMMER_MAX_REPEAT = 1;
