/**
 * @file Lobby screen: room code, players, the game's roles, and Start.
 * The host picks roles and starts the game (rulebook "Setup"); everyone
 * else sees the public role list. The server decides whether Start is
 * allowed and says why not. Players who were kicked or left wait here
 * while the game goes on. Anyone can switch to watching the next game as
 * a spectator, or back to playing. A host who watches still picks the
 * roles, starts the game, and keeps the host controls during it.
 *  
 * @version 1.0
 */

import { useState } from 'react';
import { GAME_ERRORS } from '../../../shared/game.js';
import PlayerList from '../components/PlayerList.jsx';
import RoleList from '../components/RoleList.jsx';
import RolePicker from '../components/RolePicker.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';
import { errorMessage } from '../errorMessages.js';

/** Shown in place of the code when there is none (dev previews). */
const NO_ROOM_CODE = '----';

/**
 * @param {Record<string, number>} a A role setup.
 * @param {Record<string, number>} b Another role setup.
 * @returns {boolean} True when both pick the same roles and copies.
 */
function sameSetup(a, b) {
  const entries = (setup) => JSON.stringify(Object.entries(setup).sort());
  return entries(a) === entries(b);
}

/**
 * @param {object} lobby Public lobby.
 * @returns {object[]} Room members who play (not spectators).
 */
function playingMembers(lobby) {
  return lobby.members.filter((member) => !member.spectator);
}

/**
 * @param {object} lobby Public lobby.
 * @returns {string} Why Start is disabled.
 */
function startBlockedReason(lobby) {
  const { error, minPlayers, maxPlayers } = lobby.startCheck;
  const count = playingMembers(lobby).length;
  if (error === GAME_ERRORS.TOO_FEW_PLAYERS) {
    return `Need at least ${minPlayers} players to start (${count} now).`;
  }
  if (error === GAME_ERRORS.TOO_MANY_PLAYERS) {
    return `A game can have at most ${maxPlayers} players (${count} now).`;
  }
  return errorMessage(error);
}

/**
 * @param {object} props Props from useLobby and useGame.
 * @param {object|null} props.lobby Public lobby for this room.
 * @param {string|null} props.playerId This player's id.
 * @param {string|null} props.roomCode This player's room code.
 * @param {() => Promise<object>} props.leaveRoom Leaves the room.
 * @param {(roles: object) => Promise<object>} props.setRoles Host: roles.
 * @param {() => Promise<object>} props.startGame Host: start.
 * @param {(spectate: boolean) => Promise<object>} props.setSpectating
 *   Switches between watching and playing.
 * @returns {import('react').ReactElement} The screen.
 */
export default function LobbyScreen({
  lobby,
  playerId,
  roomCode,
  leaveRoom,
  setRoles,
  startGame,
  setSpectating,
}) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  const isHost = Boolean(lobby) && lobby.hostId === playerId;
  const players = lobby ? playingMembers(lobby) : [];
  const spectators = lobby
    ? lobby.members.filter((member) => member.spectator)
    : [];
  const playerCount = players.length;
  const isSpectator = spectators.some((player) => player.id === playerId);
  const startError = lobby?.startCheck.error ?? null;
  // A player who sees the lobby while a game runs was kicked or left: they
  // wait for the next game ("Lobby, disconnects, and joining").
  const gameRunning = Boolean(lobby?.inGame);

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

  let startArea;
  if (gameRunning) {
    startArea = (
      <p className="message message-info" role="status">
        A game is in progress. You&apos;ll play in the next one.
      </p>
    );
  } else if (isHost) {
    startArea = (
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
        {isSpectator && (
          <p className="muted center">
            You&apos;ll watch this game and keep the host controls.
          </p>
        )}
      </>
    );
  } else {
    startArea = (
      <p className="muted center">
        {isSpectator
          ? 'You’ll watch the next game as a spectator.'
          : 'Waiting for the host to start…'}
      </p>
    );
  }

  const footer = (
    <>
      {startArea}
      {lobby && !gameRunning && (
        <button
          type="button"
          className="button button-secondary"
          disabled={isBusy}
          onClick={() => run(() => setSpectating(!isSpectator))}
        >
          {isSpectator ? 'Play in the next game' : 'Watch as spectator'}
        </button>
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
    <ScreenLayout
      title="Lobby"
      footer={footer}
      roleList={lobby?.roleList}
    >
      <section className="room-code-card">
        <span className="field-label">Room code</span>
        <span className="room-code">{roomCode ?? NO_ROOM_CODE}</span>
        <span className="muted">Friends join with this code.</span>
      </section>

      <h2 className="section-title">Players ({playerCount})</h2>
      {lobby ? (
        <PlayerList players={players} selfId={playerId} />
      ) : (
        <p className="muted">Loading players…</p>
      )}

      {spectators.length > 0 && (
        <>
          <h2 className="section-title">
            Spectators ({spectators.length} of {lobby.maxSpectators})
          </h2>
          <PlayerList players={spectators} selfId={playerId} />
        </>
      )}


      {lobby && (
        <>
          <h2 className="section-title">Roles in this game</h2>
          {isHost && !gameRunning ? (
            <>
              <RolePicker
                options={lobby.roleOptions}
                setup={lobby.roleSetup}
                disabled={isBusy}
                onChange={(roles) => run(() => setRoles(roles))}
              />
              {Object.keys(lobby.recommendedSetup).length > 0
                && !sameSetup(lobby.recommendedSetup, lobby.roleSetup) && (
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={isBusy}
                  onClick={() => run(() => setRoles(lobby.recommendedSetup))}
                >
                  Use recommended roles for {playerCount} players
                </button>
              )}
            </>
          ) : (
            <RoleList roles={lobby.roleList} />
          )}
        </>
      )}
    </ScreenLayout>
  );
}
