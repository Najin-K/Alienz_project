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
  ROOM_CREATE: 'room:create',
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  SESSION_RESUME: 'session:resume',
  /** Host only, in the lobby. */
  GAME_START: 'game:start',
  /** At Night: { kind, targetIds } (empty targetIds = skip). */
  NIGHT_ACTION: 'night:action',
  /** At Vote: { targetId } or { abstain: true }. */
  VOTE_CAST: 'vote:cast',
  /** Host only, at Vote: close the vote now. */
  VOTE_CLOSE: 'vote:close',
  /** Host only, at Night, Dawn, or Day: end the phase now. */
  PHASE_SKIP: 'phase:skip',
  /** Host only, after Game Over: back to the lobby, same room. */
  GAME_PLAY_AGAIN: 'game:playAgain',
});

/** Events the server pushes to clients. */
export const SERVER_EVENTS = Object.freeze({
  LOBBY_UPDATE: 'lobby:update',
  /**
   * One player's view of the game, built by getPlayerView and sent only to
   * that player's socket. null means "no game; show the lobby".
   */
  GAME_VIEW: 'game:view',
});

/**
 * Dev-only test helpers. The server only listens for these when
 * NODE_ENV=development.
 */
export const DEV_EVENTS = Object.freeze({
  ADD_BOTS: 'dev:addBots',
  REVEAL_ALL: 'dev:revealAll',
  END_GAME: 'dev:endGame',
});

/** Socket.IO's own lifecycle events, named here so no file types them. */
export const SOCKET_IO_EVENTS = Object.freeze({
  CONNECTION: 'connection',
  CONNECT: 'connect',
  DISCONNECT: 'disconnect',
});
