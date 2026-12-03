/**
 * @file Home screen: enter a name, then create a room or join one by code,
 * as a player or a spectator. Spectators can join a game in progress.
 *  
 * @version 1.0
 */

import { useState } from 'react';
import {
  NAME_MAX_LENGTH,
  ROOM_CODE_LENGTH,
  isRoomCodeFormat,
  normalizeName,
  normalizeRoomCode,
} from '../../../shared/lobby.js';
import ScreenLayout from '../components/ScreenLayout.jsx';
import { errorMessage } from '../errorMessages.js';

/**
 * @param {object} props Props from useLobby.
 * @param {(name: string) => Promise<object>} props.createRoom Creates a
 *   room.
 * @param {(code: string, name: string, spectate?: boolean) =>
 *   Promise<object>} props.joinRoom Joins a room.
 * @param {string|null} props.sessionError Why the last session ended.
 * @returns {import('react').ReactElement} The screen.
 */
export default function HomeScreen({ createRoom, joinRoom, sessionError }) {
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  const canCreate = normalizeName(name).length > 0 && !isBusy;
  const canJoin = canCreate && isRoomCodeFormat(roomCode);
  const message = error
    ?? (sessionError ? errorMessage(sessionError) : null);

  /** @param {() => Promise<object>} action Request to send. */
  async function submit(action) {
    setIsBusy(true);
    setError(null);
    const reply = await action();
    if (!reply.ok) {
      setError(errorMessage(reply.error));
      setIsBusy(false);
    }
  }

  return (
    <ScreenLayout title="Alienz" subtitle="Grab your phones. Trust no one.">
      <label className="field">
        <span className="field-label">Your name</span>
        <input
          className="input"
          type="text"
          value={name}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="nickname"
          autoCapitalize="words"
          enterKeyHint="done"
          onChange={(event) => setName(event.target.value)}
        />
      </label>

      <button
        type="button"
        className="button button-primary"
        disabled={!canCreate}
        onClick={() => submit(() => createRoom(name))}
      >
        Create room
      </button>

      <p className="divider">or join a room</p>

      <label className="field">
        <span className="field-label">Room code</span>
        <input
          className="input input-code"
          type="text"
          value={roomCode}
          maxLength={ROOM_CODE_LENGTH}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={(event) =>
            setRoomCode(normalizeRoomCode(event.target.value))}
        />
      </label>

      <button
        type="button"
        className="button button-secondary"
        disabled={!canJoin}
        onClick={() => submit(() => joinRoom(roomCode, name))}
      >
        Join room
      </button>

      <button
        type="button"
        className="button button-ghost"
        disabled={!canJoin}
        onClick={() => submit(() => joinRoom(roomCode, name, true))}
      >
        Watch as spectator
      </button>


      {message && (
        <p className="message message-error" role="alert">{message}</p>
      )}
    </ScreenLayout>
  );
}
