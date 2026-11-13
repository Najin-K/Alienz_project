/**
 * @file Game over: who won and why, as the server tells it. The Head is
 * named only when the rulebook reveals them (caught by a vote or the
 * trap, or the Head was kicked or left). Players win or lose with the
 * team they're on at the end. When the Head left, nobody wins, and every
 * remaining player's role and team is listed ("Lobby, disconnects, and
 * joining").
 *  
 * @version 1.0
 */

import { useState } from 'react';
import { OUTCOME_REASONS, TEAMS } from '../../../shared/game.js';
import Announcements from '../components/Announcements.jsx';
import RoleCard from '../components/RoleCard.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';
import { errorMessage } from '../errorMessages.js';

const WINNER_TITLES = Object.freeze({
  [TEAMS.HUMANS]: 'Humans win',
  [TEAMS.ALIENS]: 'Aliens win',
});
const HEAD_LEFT_TITLE = 'The Head Alien left the game';
const TEAM_LABELS = Object.freeze({
  [TEAMS.HUMANS]: 'Human team',
  [TEAMS.ALIENS]: 'Alien team',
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
  const headLeft = over.reason === OUTCOME_REASONS.HEAD_LEFT;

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
      title={headLeft ? HEAD_LEFT_TITLE : WINNER_TITLES[over.winner]}
      subtitle={`Game over after round ${view.round}.`}
      footer={footer}
      roleList={view.roleList}
    >
      <Announcements items={view.announcements} />
      {over.youWin !== null && (
        <p className={over.youWin ? 'result-banner is-win'
          : 'result-banner is-loss'}>
          {over.youWin ? 'You win!' : 'You lose.'}
        </p>
      )}
      <p className="message message-info">{over.text}</p>
      {over.players && (
        <>
          <h2 className="section-title">Everyone&apos;s roles</h2>
          <ul className="player-list">
            {over.players.map((player) => (
              <li key={player.id} className="player-row">
                <span className="player-name">
                  {player.name}
                  {player.id === view.me.id && (
                    <span className="player-you"> (you)</span>
                  )}
                </span>
                <span className="reveal-role">
                  <span>{player.role.name}</span>
                  <span className={`team-tag team-${player.team}`}>
                    {TEAM_LABELS[player.team]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <RoleCard me={view.me} headIntel={view.headIntel} />
    </ScreenLayout>
  );
}
