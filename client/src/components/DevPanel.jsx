/**
 * @file Dev-only test panel: add bot players, see every role, end the
 * game. Rendered only when
 * import.meta.env.DEV is true, so production builds drop it; the server
 * also ignores these requests outside NODE_ENV=development.
 * @author Kevin Tran
 * @version 1.0
 */

import { useState } from 'react';
import { errorMessage } from '../errorMessages.js';

/**
 * @param {object} props Props.
 * @param {boolean} props.inGame Whether a game is running.
 * @param {{ addBots: Function, revealAll: Function, endGame: Function }} props.dev Dev actions from useGame.
 * @returns {import('react').ReactElement} The panel.
 */
export default function DevPanel({ inGame, dev }) {
  const [roles, setRoles] = useState(null);
  const [error, setError] = useState(null);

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
