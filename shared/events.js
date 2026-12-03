/**
 * @file Socket event names used by both the server and the client.
 * Import from here instead of typing event strings by hand.
 *
 * @version 1.0
 */

/**
 * Events the client sends to the server. The server answers each one with
 * a Socket.IO acknowledgement: { ok: true, ... } or { ok: false, error }.
 */
export const CLIENT_EVENTS = Object.freeze({
  ROOM_CREATE: "room:create",
  /**
   * { roomCode, name, spectate? }. With spectate: true the player joins as
   * a spectator, which also works while a game is running.
   */
  ROOM_JOIN: "room:join",
  /**
   * In the lobby, anyone but the host: { spectate } to watch the next
   * game instead of playing, or to play again.
   */
  ROOM_SPECTATE: "room:spectate",
  ROOM_LEAVE: "room:leave",
  SESSION_RESUME: "session:resume",
  /** Host only, in the lobby: { roles: { [roleId]: copies } }. */
  ROLES_SET: "roles:set",
  /** Host only, in the lobby. */
  GAME_START: "game:start",
  /**
   * At Night: { kind, targetIds } (empty targetIds = skip). The Head's
   * abduction may add roleIds; the Hive Mind sends text.
   */
  NIGHT_ACTION: "night:action",
  /** At Vote: { targetId } or { abstain: true }. */
  VOTE_CAST: "vote:cast",
  /** Host only, at Vote: close the vote now. */
  VOTE_CLOSE: "vote:close",
  /** Host only, after Game Over: back to the lobby, same room. */
  GAME_PLAY_AGAIN: "game:playAgain",
  /** Host only, during a game: { playerId } of the player to kick. */
  GAME_KICK: "game:kick",
  /** Any player but the host, during a game: leave it (like a kick). */
  GAME_LEAVE: "game:leave",
});

/** Events the server pushes to clients. */
export const SERVER_EVENTS = Object.freeze({
  LOBBY_UPDATE: "lobby:update",
  /**
   * One player's view of the game, built by getPlayerView and sent only to
   * that player's socket. null means "no game; show the lobby". A
   * spectator gets getSpectatorView instead (view.spectator is true).
   */

  GAME_VIEW: "game:view",
});

/**
 * Dev-only test helpers. The server only listens for these when
 * NODE_ENV=development.
 */
export const DEV_EVENTS = Object.freeze({
  ADD_BOTS: "dev:addBots",
  REVEAL_ALL: "dev:revealAll",
  END_GAME: "dev:endGame",
  /**
   * Host only, in any phase but Game Over: end the phase at once, as if
   * its timer ran out; the Vote closes.
   */
  SKIP_PHASE: "dev:skipPhase",
});

/** Socket.IO's own lifecycle events, named here so no file types them. */
export const SOCKET_IO_EVENTS = Object.freeze({
  CONNECTION: "connection",
  CONNECT: "connect",
  DISCONNECT: "disconnect",
});
