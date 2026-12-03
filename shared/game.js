/**
 * @file Game ids shared by the server and the client: phases, teams,
 * ballot and night-action kinds, and game error codes. Rule values (timers,
 * thresholds, role limits) live on the server in server/src/game/.
 *
 * @version 1.0
 */

/**
 * Phases of a round (rulebook "Round structure": Night, Dawn, Day, Vote),
 * plus the end of the game.
 */
export const PHASES = Object.freeze({
  NIGHT: "night",
  DAWN: "dawn",
  DAY: "day",
  VOTE: "vote",
  OVER: "over",
});

/** Teams (rulebook "Teams and win conditions"). */
export const TEAMS = Object.freeze({
  HUMANS: "humans",
  ALIENS: "aliens",
});

/**
 * Night action kinds a client can send, each with { kind, targetIds }.
 * An empty targetIds means "skip tonight". The Head's abduction may add
 * roleIds (one per target); the Hive Mind sends text instead of targets.
 */
export const NIGHT_ACTIONS = Object.freeze({
  /** The fake button for idle players (rulebook "Round structure"). */
  FAKE: "fake",
  /** The Head's abduction (rulebook "Head Alien"). */
  ABDUCT: "abduct",
  /** Jammer: jam one player (rulebook "Jammer"). */
  JAM: "jam",
  /** Hypnotist: once per game (rulebook "Hypnotist"). */
  HYPNOTIZE: "hypnotize",
  /** Incubator: plant an egg, once per game (rulebook "Incubator"). */
  PLANT_EGG: "plantEgg",
  /** Hive Mind: one anonymous message to every alien ("Hive Mind"). */
  MESSAGE: "message",
  /** Tinfoil Hatter: put a hat on a player ("Tinfoil Hatter"). */
  HAT: "hat",
  /** Hunter: { kind, set } — set the one trap tonight ("Hunter"). */
  SET_TRAP: "setTrap",
  /** Conspiracy Theorist: check three other players. */
  CHECK: "check",
  /** Doctor: heal a player ("Doctor"). */
  HEAL: "heal",
});

/** What a vote did (rulebook "Voting", Result). */
export const VOTE_RESULTS = Object.freeze({
  /** The voted player is the Head Alien. Humans win. */
  CAUGHT: "caught",
  /** The voted player isn't the Head; they keep playing. */
  MISS: "miss",
  /** Nobody reached the threshold; nothing happens. */
  NO_MAJORITY: "noMajority",
});

/** Why a game ended (rulebook "Teams and win conditions"). */
export const OUTCOME_REASONS = Object.freeze({
  VOTE: "vote",
  MAJORITY: "majority",
  ROUND_LIMIT: "roundLimit",
  /** The Hunter's trap caught the Head ("Hunter"). */
  TRAP: "trap",
  /** The Head was kicked or left; nobody wins ("Lobby, disconnects, and
   * joining"). */
  HEAD_LEFT: "headLeft",
});

/** How a player left a game in progress ("Lobby, disconnects, and
 * joining"). */
export const DEPARTURE_KINDS = Object.freeze({
  KICKED: "kicked",
  LEFT: "left",
});

/** Error codes returned in { ok: false, error } acknowledgements. */
export const GAME_ERRORS = Object.freeze({
  NOT_HOST: "NOT_HOST",
  NOT_IN_GAME: "NOT_IN_GAME",
  ALREADY_IN_GAME: "ALREADY_IN_GAME",
  TOO_FEW_PLAYERS: "TOO_FEW_PLAYERS",
  TOO_MANY_PLAYERS: "TOO_MANY_PLAYERS",
  ROLE_SETUP_INVALID: "ROLE_SETUP_INVALID",
  TOO_MANY_ROLES: "TOO_MANY_ROLES",
  PAIRED_ROLES: "PAIRED_ROLES",
  ROLE_NOT_AVAILABLE: "ROLE_NOT_AVAILABLE",
  WRONG_PHASE: "WRONG_PHASE",
  INVALID_ACTION: "INVALID_ACTION",
  INVALID_TARGET: "INVALID_TARGET",
  /** The Head picked an alien role that isn't available. */
  INVALID_ROLE_CHOICE: "INVALID_ROLE_CHOICE",
  /** The Hive Mind's message is too long. */
  MESSAGE_TOO_LONG: "MESSAGE_TOO_LONG",
  /** A hypnotized player's ballot copies the Hypnotist's this round. */
  HYPNOTIZED: "HYPNOTIZED",
  /** The host tried to kick themselves. */
  CANNOT_KICK_SELF: "CANNOT_KICK_SELF",
  /** The host can't leave a game in progress. */
  HOST_CANNOT_LEAVE: "HOST_CANNOT_LEAVE",
});
