/**
 * @file The host's Players page during a game (rulebook "Lobby,
 * disconnects, and joining"): every player, whether they're connected,
 * and a Kick button with a confirm step for everyone but the host. It
 * never shows roles or teams. The game keeps running underneath.
 *  
 * @version 1.0
 */

import { useState } from 'react';
import { PHASES } from '../../../shared/game.js';
import Announcements from '../components/Announcements.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import Countdown from '../components/Countdown.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';
import { errorMessage } from '../errorMessages.js';

const PHASE_NAMES = Object.freeze({
  [PHASES.NIGHT]: 'Night',
  [PHASES.DAWN]: 'Dawn',
  [PHASES.DAY]: 'Day',
  [PHASES.VOTE]: 'Vote',
});

/**
 * @param {object} props Props from useGame and App.
 * @param {object} props.view The host's game view.
 * @param {number} props.receivedAt When the view arrived.
 * @param {(playerId: string) => Promise<object>} props.kick Kicks a player.
 * @param {() => void} props.closePlayers Back to the game screen.
 * @returns {import('react').ReactElement} The screen.
 */
export default function PlayersScreen({
  view,
  receivedAt,
  kick,
  closePlayers,
}) {
  const [error, setError] = useState(null);

  /** @param {string} playerId Player to kick. */
  async function kickPlayer(playerId) {
    setError(null);
    const reply = await kick(playerId);
    if (!reply.ok) {
      setError(errorMessage(reply.error));
    }
  }

  const footer = (
    <>
      <button
        type="button"
        className="button button-primary"
        onClick={closePlayers}
      >
        Back to the game
      </button>
      {error && (
        <p className="message message-error" role="alert">{error}</p>
      )}
    </>
  );

  return (
    <ScreenLayout
      title="Players"
      subtitle={`${PHASE_NAMES[view.phase]} ${view.round}. A kicked player `
        + 'waits in the lobby and plays the next game.'}
      footer={footer}
      roleList={view.roleList}
    >
      <Countdown
        remainingMs={view.remainingMs}
        receivedAt={receivedAt}
        label={`${PHASE_NAMES[view.phase]} ends in`}
      />
      <Announcements items={view.announcements} />
      <ul className="player-list">
        {/* A watching host's view also lists players who left. */}
        {view.players.filter((player) => player.inGame !== false)
          .map((player) => (
          <li
            key={player.id}
            className={player.connected ? 'player-row kick-row'
              : 'player-row kick-row is-offline'}
          >
            <span className="player-name">
              {player.name}
              {player.id === view.me.id && (
                <span className="player-you"> (you)</span>
              )}
            </span>
            <span className="player-badges">
              {player.isBot && <span className="badge badge-muted">Bot</span>}
              {player.isHost && <span className="badge">Host</span>}
              {player.connected ? (
                <span className="badge">Online</span>
              ) : (
                <span className="badge badge-warning">Reconnecting</span>
              )}
            </span>
            {player.id !== view.me.id && (
              <ConfirmButton
                inline
                label="Kick"
                confirmLabel={`Kick ${player.name}`}
                onConfirm={() => kickPlayer(player.id)}
              />
            )}
          </li>
        ))}
      </ul>
    </ScreenLayout>
  );
}
