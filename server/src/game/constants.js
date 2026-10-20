/**
 * @file Rule values. Every number here comes from the rulebook (Alienz
 * Master Rules, in the context folder); each comment names the section.
 * Change a value here, never inline in game code.
 * @author Kevin Tran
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
