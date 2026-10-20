/**
 * @file The one Socket.IO connection the whole app shares. Keeps the
 * player's session token (localStorage, with an in-memory fallback) and,
 * on every connect or reconnect, asks the server to resume that session.
 * That is what puts a refreshed or unlocked phone back in the same room.
 * @author Kevin Tran
 * @version 1.0
 */

import { useSyncExternalStore } from 'react';
import { io } from 'socket.io-client';
import { CLIENT_EVENTS, SOCKET_IO_EVENTS } from '../../../shared/events.js';
import { LOBBY_ERRORS } from '../../../shared/lobby.js';

/** How long to wait for the server to answer a request. */
export const ACK_TIMEOUT_MS = 8000;

/** Where this player stands with the server. */
export const SESSION_STATUS = Object.freeze({
  /** A saved session exists and the server has not confirmed it yet. */
  RESUMING: 'resuming',
  /** Not in a room. */
  NONE: 'none',
  /** In a room. */
  ACTIVE: 'active',
});

const SESSION_TOKEN_KEY = 'alienz.sessionToken';
const VISIBILITY_CHANGE = 'visibilitychange';
const VISIBLE = 'visible';
/** Blank means same origin: the Vite proxy in dev, nginx in Docker. */
const SERVER_URL = import.meta.env.VITE_SERVER_URL || undefined;

/** The shared socket. Connects as soon as the app loads. */
export const socket = io(SERVER_URL);

/**
 * Reads the saved token once at startup. Storage can be blocked (private
 * browsing, strict settings), so failures fall back to "no token".
 *
 * @returns {string|null} The saved token.
 */
function loadStoredToken() {
  try {
    return window.localStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Current token. Always kept in memory, mirrored to localStorage. */
let sessionToken = loadStoredToken();

/**
 * Saves or clears the token in memory and, when allowed, in localStorage.
 *
 * @param {string|null} token Token to save, or null to clear it.
 */
function storeToken(token) {
  sessionToken = token;
  try {
    if (token) {
      window.localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Storage is blocked. The in-memory copy still covers reconnects,
    // but a full page refresh will start a new session.
  }
}

let state = {
  isConnected: socket.connected,
  status: sessionToken ? SESSION_STATUS.RESUMING : SESSION_STATUS.NONE,
  playerId: null,
  roomCode: null,
  /** Why the last session ended, as a LOBBY_ERRORS code, or null. */
  sessionError: null,
};
const listeners = new Set();

/** @param {Partial<typeof state>} patch Fields to change. */
function setState(patch) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

/**
 * @param {() => void} listener Called after every state change.
 * @returns {() => void} Unsubscribe function.
 */
function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** @returns {typeof state} The current state. */
function getSnapshot() {
  return state;
}

/**
 * Records a session the server just created (after create or join).
 *
 * @param {{ sessionToken: string, playerId: string, roomCode: string }}
 *   session Values from the server's reply.
 */
export function startSession({ sessionToken: token, playerId, roomCode }) {
  storeToken(token);
  setState({
    status: SESSION_STATUS.ACTIVE,
    playerId,
    roomCode,
    sessionError: null,
  });
}

/**
 * Forgets the session (after leaving, or when the server no longer knows
 * it).
 *
 * @param {string|null} [sessionError] Why it ended, if not by choice.
 */
export function endSession(sessionError = null) {
  storeToken(null);
  setState({
    status: SESSION_STATUS.NONE,
    playerId: null,
    roomCode: null,
    sessionError,
  });
}

/**
 * Sends a request on the shared socket and waits for the server's
 * acknowledgement.
 *
 * @param {string} eventName A CLIENT_EVENTS or DEV_EVENTS name.
 * @param {object} [payload] Request body.
 * @returns {Promise<{ ok: boolean, error?: string }>} The reply, or a
 *   SERVER_UNREACHABLE error on timeout.
 */
export async function request(eventName, payload = {}) {
  try {
    return await socket.timeout(ACK_TIMEOUT_MS).emitWithAck(eventName, payload);
  } catch {
    return { ok: false, error: LOBBY_ERRORS.SERVER_UNREACHABLE };
  }
}

/** Asks the server to put this socket back into the saved session. */
async function resumeSession() {
  if (!sessionToken) {
    if (state.status === SESSION_STATUS.RESUMING) {
      setState({ status: SESSION_STATUS.NONE });
    }
    return;
  }
  const token = sessionToken;
  let reply;
  try {
    reply = await socket
      .timeout(ACK_TIMEOUT_MS)
      .emitWithAck(CLIENT_EVENTS.SESSION_RESUME, { sessionToken: token });
  } catch {
    // No answer in time. Try again while connected; otherwise the next
    // connect will.
    if (socket.connected) {
      resumeSession();
    }
    return;
  }
  if (token !== sessionToken) {
    return; // The player left or switched rooms while waiting.
  }
  if (reply.ok) {
    setState({
      status: SESSION_STATUS.ACTIVE,
      playerId: reply.playerId,
      roomCode: reply.roomCode,
    });
  } else if (reply.error === LOBBY_ERRORS.SESSION_NOT_FOUND) {
    endSession(reply.error);
  }
}

/** Reconnects right away when a backgrounded tab or locked phone returns. */
function handleVisibilityChange() {
  if (document.visibilityState === VISIBLE && !socket.connected) {
    socket.connect();
  }
}

socket.on(SOCKET_IO_EVENTS.CONNECT, () => {
  setState({ isConnected: true });
  resumeSession();
});
socket.on(SOCKET_IO_EVENTS.DISCONNECT, () => {
  setState({ isConnected: false });
});
document.addEventListener(VISIBILITY_CHANGE, handleVisibilityChange);

if (import.meta.hot) {
  // Dev only: close this socket before hot reload creates a new one.
  import.meta.hot.dispose(() => {
    document.removeEventListener(VISIBILITY_CHANGE, handleVisibilityChange);
    socket.disconnect();
  });
}

/**
 * Reads the shared connection and session state. Safe to call from any
 * number of components; they all see the same socket.
 *
 * @returns {{ socket: import('socket.io-client').Socket,
 *   isConnected: boolean, status: string, playerId: string|null,
 *   roomCode: string|null, sessionError: string|null }} Current state.
 */
export function useSocket() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  return { socket, ...snapshot };
}
