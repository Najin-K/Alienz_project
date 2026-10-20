/**
 * @file Game over: who won and why, as the server tells it. The Head is
 * named only when a vote caught them. Players win or lose with the team
 * they're on at the end.
 * @author Kevin Tran
 * @version 1.0
 */

import { useState } from 'react';
import { TEAMS } from '../../../shared/game.js';
import RoleCard from '../components/RoleCard.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';
import { errorMessage } from '../errorMessages.js';

const WINNER_TITLES = Object.freeze({
  [TEAMS.HUMANS]: 'Humans win',
  [TEAMS.ALIENS]: 'Aliens win',
});

/**
 * @param {object} props Props from useGame and useLobby.
 * @param {object} props.view This player's game view.
 * @param {() => Promise<object>} props.leaveRoom Leaves the room.
 * @param {() => Promise<object>} props.playAgain Host: back to lobby.
 * @returns {import('react').ReactElement} The screen.
 */
export default function GameOverScreen({ view, leaveRoom, playAgain }) {
  const [error, setError] = useState(null);
  const { over } = view;

  /** @param {() => Promise<object>} action Request to send. */
  async function run(action) {
    setError(null);
    const reply = await action();
    if (!reply.ok) {
      setError(errorMessage(reply.error));
    }
  }

  const footer = (
    <>
      {view.me.isHost ? (
        <button
          type="button"
          className="button button-primary"
          onClick={() => run(playAgain)}
        >
          Play again
        </button>
      ) : (
        <p className="muted center">
          The host can start a new game in this room.
        </p>
      )}
      <button
        type="button"
        className="button button-ghost"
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
      title={WINNER_TITLES[over.winner]}
      subtitle={`Game over after round ${view.round}.`}
      footer={footer}
    >
      <p className={over.youWin ? 'result-banner is-win'
        : 'result-banner is-loss'}>
        {over.youWin ? 'You win!' : 'You lose.'}
      </p>
      <p className="message message-info">{over.text}</p>
      <RoleCard me={view.me} headIntel={view.headIntel} />
    </ScreenLayout>
  );
}
