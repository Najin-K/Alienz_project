/**
 * @file Lobby screen: room code, players, and Start. The host starts the
 * game (rulebook "Setup"); everyone else waits. The server decides whether
 * Start is allowed and says why not.
 * @author Kevin Tran
 * @version 1.0
 */

import { useState } from 'react';
import { GAME_ERRORS } from '../../../shared/game.js';
import PlayerList from '../components/PlayerList.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';
import { errorMessage } from '../errorMessages.js';

/** Shown in place of the code when there is none (dev previews). */
const NO_ROOM_CODE = '----';

/**
 * @param {object} lobby Public lobby.
 * @returns {string} Why Start is disabled.
 */
function startBlockedReason(lobby) {
  const { error, minPlayers, maxPlayers } = lobby.startCheck;
  const count = lobby.players.length;
  if (error === GAME_ERRORS.TOO_FEW_PLAYERS) {
    return `Need at least ${minPlayers} players to start (${count} now).`;
  }
  if (error === GAME_ERRORS.TOO_MANY_PLAYERS) {
    return `A game can have at most ${maxPlayers} players (${count} now).`;
  }
  return errorMessage(error);
}

/**
 * @param {object} props Props from useLobby.
 * @param {object|null} props.lobby Public lobby for this room.
 * @param {string|null} props.playerId This player's id.
 * @param {string|null} props.roomCode This player's room code.
 * @param {() => Promise<object>} props.leaveRoom Leaves the room.
 * @param {() => Promise<object>} props.startGame Host: start.
 * @returns {import('react').ReactElement} The screen.
 */
export default function LobbyScreen({
  lobby,
  playerId,
  roomCode,
  leaveRoom,
  startGame,
}) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  const isHost = Boolean(lobby) && lobby.hostId === playerId;
  const playerCount = lobby ? lobby.players.length : 0;
  const startError = lobby?.startCheck.error ?? null;

  /** @param {() => Promise<object>} action Request to send. */
  async function run(action) {
    setIsBusy(true);
    setError(null);
    const reply = await action();
    if (!reply.ok) {
      setError(errorMessage(reply.error));
    }
    setIsBusy(false);
  }

  const footer = (
    <>
      {isHost ? (
        <>
          <button
            type="button"
            className="button button-primary"
            disabled={isBusy || Boolean(startError)}
            onClick={() => run(startGame)}
          >
            Start game
          </button>
          {startError && (
            <p className="muted center">{startBlockedReason(lobby)}</p>
          )}
        </>
      ) : (
        <p className="muted center">Waiting for the host to start…</p>
      )}
      <button
        type="button"
        className="button button-ghost"
        disabled={isBusy}
        onClick={() => run(leaveRoom)}
      >
        Leave room
      </button>
      {error && (
        <p className="message message-error" role="alert">{error}</p>
      )}
    </>
  );

  return (
    <ScreenLayout title="Lobby" footer={footer}>
      <section className="room-code-card">
        <span className="field-label">Room code</span>
        <span className="room-code">{roomCode ?? NO_ROOM_CODE}</span>
        <span className="muted">Friends join with this code.</span>
      </section>

      <h2 className="section-title">Players ({playerCount})</h2>
      {lobby ? (
        <PlayerList players={lobby.players} selfId={playerId} />
      ) : (
        <p className="muted">Loading players…</p>
      )}

      <h2 className="section-title">Roles in this game</h2>
      <p className="muted">
        One random player is the Head Alien. Everyone else starts as a
        Civilian, and anyone the Head abducts becomes a Regular Alien.
      </p>
    </ScreenLayout>
  );
}
