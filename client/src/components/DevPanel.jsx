/**
 * @file Dev-only test panel: add bot players, see every role, skip the
 * current phase (host), end the game. Rendered only when
 * import.meta.env.DEV is true, so production builds drop it; the server
 * also ignores these requests outside NODE_ENV=development.
 *  
 * @version 1.0
 */

import { useState } from 'react';
import { PHASES } from '../../../shared/game.js';
import { errorMessage } from '../errorMessages.js';

/**
 * The host's skip button in each phase it works in, and its confirm. A
 * plain object, not Object.freeze: a call here would keep this table in
 * production builds, which must not contain the panel.
 */
const SKIP_BUTTONS = {
  [PHASES.NIGHT]: {
    label: 'Skip to Dawn',
    confirmLabel: 'Tap again to end the Night now',
  },
  [PHASES.DAWN]: {
    label: 'Skip to Day',
    confirmLabel: 'Tap again to start the Day now',
  },
  [PHASES.DAY]: {
    label: 'Skip to Vote',
    confirmLabel: 'Tap again to start the vote now',
  },
  [PHASES.VOTE]: {
    label: 'Close the vote',
    confirmLabel: 'Tap again to close the vote now',
  },
};

/**
 * Skips the current phase, with a second tap to confirm. The panel gives
 * it a new key in each phase, so a half-done confirm never carries over.
 *
 * @param {object} props Props.
 * @param {string} props.label The first tap's text.
 * @param {string} props.confirmLabel The second tap's text.
 * @param {() => void} props.onConfirm Sends the skip.
 * @returns {import('react').ReactElement} The button.
 */
function SkipPhaseButton({ label, confirmLabel, onConfirm }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button type="button" className="button button-ghost"
        onClick={() => setConfirming(true)}>
        {label}
      </button>
    );
  }
  return (
    <button type="button" className="button button-secondary"
      onClick={() => {
        setConfirming(false);
        onConfirm();
      }}>
      {confirmLabel}
    </button>
  );
}

/**
 * @param {object} props Props.
 * @param {boolean} props.inGame Whether a game is running.
 * @param {string|null} props.hostPhase The game's phase when this player
 *   is the host; null otherwise.
 * @param {{ addBots: Function, revealAll: Function, endGame: Function,
 *   skipPhase: Function }} props.dev Dev actions from useGame.
 * @returns {import('react').ReactElement} The panel.
 */
export default function DevPanel({ inGame, hostPhase, dev }) {
  const [roles, setRoles] = useState(null);
  const [error, setError] = useState(null);
  const skipButton = SKIP_BUTTONS[hostPhase];

  /** @param {() => Promise<object>} action Dev request. */
  async function run(action) {
    setError(null);
    const reply = await action();
    if (!reply.ok) {
      setError(errorMessage(reply.error));
    }
    return reply;
  }

  async function toggleRoles() {
    if (roles) {
      setRoles(null);
      return;
    }
    const reply = await run(dev.revealAll);
    if (reply.ok) {
      setRoles(reply.roles);
    }
  }

  return (
    <aside className="dev-panel" aria-label="Developer tools">
      <p className="dev-panel-title">Dev tools (not in production)</p>
      {inGame ? (
        <div className="dev-panel-actions">
          <button type="button" className="button button-ghost"
            onClick={toggleRoles}>
            {roles ? 'Hide all roles' : 'Show all roles'}
          </button>
          {skipButton && (
            <SkipPhaseButton
              key={hostPhase}
              label={skipButton.label}
              confirmLabel={skipButton.confirmLabel}
              onConfirm={() => run(dev.skipPhase)}
            />
          )}
          <button type="button" className="button button-ghost"
            onClick={() => run(dev.endGame)}>
            End game
          </button>
        </div>
      ) : (
        <button type="button" className="button button-ghost"
          onClick={() => run(dev.addBots)}>
          Add bots up to the minimum
        </button>
      )}
      {roles && (
        <ul className="dev-panel-roles">
          {roles.map((entry) => (
            <li key={entry.name}>
              {entry.name}: {entry.role} ({entry.team})
              {entry.isHead && ' — Head'}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="message message-error">{error}</p>}
    </aside>
  );
}
