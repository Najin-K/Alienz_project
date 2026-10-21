/**
 * @file Game ids shared by the server and the client: phases, teams,
 * ballot and night-action kinds, and game error codes. Rule values (timers,
 * thresholds) live on the server in server/src/game/.
 * 
 * @version 1.0
 */

/**
 * Phases of a round (rulebook "Round structure": Night, Dawn, Day, Vote),
 * plus the end of the game.
 */
export const PHASES = Object.freeze({
  NIGHT: 'night',
  DAWN: 'dawn',
  DAY: 'day',
  VOTE: 'vote',
  OVER: 'over',
});

/** Teams (rulebook "Teams and win conditions"). */
export const TEAMS = Object.freeze({
  HUMANS: 'humans',
  ALIENS: 'aliens',
});

/**
 * Night action kinds a client can send, each with { kind, targetIds }.
 * An empty targetIds means "skip tonight".
 */
export const NIGHT_ACTIONS = Object.freeze({
  /** The fake button for idle players (rulebook "Round structure"). */
  FAKE: 'fake',
  /** The Head's abduction (rulebook "Head Alien"). */
  ABDUCT: 'abduct',
});

/** What a vote did (rulebook "Voting", Result). */
export const VOTE_RESULTS = Object.freeze({
  /** The voted player is the Head Alien. Humans win. */
  CAUGHT: 'caught',
  /** The voted player isn't the Head; they keep playing. */
  MISS: 'miss',
  /** Nobody reached the threshold; nothing happens. */
  NO_MAJORITY: 'noMajority',
});

/** Why a game ended (rulebook "Teams and win conditions"). */
export const OUTCOME_REASONS = Object.freeze({
  VOTE: 'vote',
  MAJORITY: 'majority',
  ROUND_LIMIT: 'roundLimit',
});

/** Error codes returned in { ok: false, error } acknowledgements. */
export const GAME_ERRORS = Object.freeze({
  NOT_HOST: 'NOT_HOST',
  NOT_IN_GAME: 'NOT_IN_GAME',
  ALREADY_IN_GAME: 'ALREADY_IN_GAME',
  TOO_FEW_PLAYERS: 'TOO_FEW_PLAYERS',
  TOO_MANY_PLAYERS: 'TOO_MANY_PLAYERS',
  WRONG_PHASE: 'WRONG_PHASE',
  INVALID_ACTION: 'INVALID_ACTION',
  INVALID_TARGET: 'INVALID_TARGET',
});
