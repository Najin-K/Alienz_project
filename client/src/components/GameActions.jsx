/**
 * @file The table-management action at the bottom of each game screen:
 * the host opens the Players page to kick someone; everyone else can leave
 * the game, which works like being kicked (rulebook "Lobby, disconnects,
 * and joining"). The host can't leave a game in progress.
 *  
 * @version 1.0
 */

import { useState } from 'react';
import { errorMessage } from '../errorMessages.js';
import ConfirmButton from './ConfirmButton.jsx';

/**
 * @param {object} props Props.
 * @param {object} props.view This player's game view.
 * @param {() => void} props.openPlayers Host: opens the Players page.
 * @param {() => Promise<object>} props.leaveGame Leaves the game.
 * @returns {import('react').ReactElement} The action.
 */
export default function GameActions({ view, openPlayers, leaveGame }) {
  const [error, setError] = useState(null);

  if (view.me.isHost) {
    return (
      <button
        type="button"
        className="button button-ghost"
        onClick={openPlayers}
      >
        Players
      </button>
    );
  }

  async function leave() {
    setError(null);
    const reply = await leaveGame();
    if (!reply.ok) {
      setError(errorMessage(reply.error));
    }
  }

  return (
    <>
      <ConfirmButton
        label="Leave game"
        confirmLabel="Yes, leave the game"
        note="You'll wait in the lobby and play the next game."
        onConfirm={leave}
      />
      {error && (
        <p className="message message-error" role="alert">{error}</p>
      )}
    </>
  );
}
