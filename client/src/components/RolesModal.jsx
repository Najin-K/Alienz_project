/**
 * @file The Roles sheet: a reference for every role, the night order, and
 * the main rules, with the roles in this game highlighted. It only reads
 * the game's public role list (rulebook "Setup": the role list is public)
 * and the shared role text; it never shows anyone's role or private news.
 * Text comes from shared/roles.js; the rules list below follows the
 * rulebook sections named beside each line.
 *  
 * @version 1.0
 */

import { useId, useLayoutEffect, useRef } from 'react';
import { TEAMS } from '../../../shared/game.js';
import { NIGHT_ORDER, ROLE_INFO } from '../../../shared/roles.js';
import RoleList from './RoleList.jsx';

const TEAM_GROUPS = Object.freeze([
  [TEAMS.ALIENS, 'Alien team', 'The Head hands these roles out as they '
    + 'convert players.'],
  [TEAMS.HUMANS, 'Human team', 'Dealt at the start. Everyone else is a '
    + 'Civilian.'],
]);

const RULES = Object.freeze([
  // "Teams and win conditions"
  'Humans win by catching the Head Alien, with a vote or the Hunter\'s '
    + 'trap.',
  'Aliens win if they are the majority of all players after a vote, or if '
    + 'the round limit is reached with the Head still free. A vote that '
    + 'catches the Head still wins for humans.',
  // "Voting"
  'A vote needs more than half of all players on one name. On the Head, '
    + 'humans win. On anyone else, the app says they are not the Head and '
    + 'they keep playing. Nobody is ever eliminated.',
  // "Head Alien", "What converts know"
  'Only the Head knows who the aliens are. Converts don\'t know the Head, '
    + 'the other aliens, or how many there are.',
  // "Private notifications"
  'The app tells each player only what happened to them. Only vote '
    + 'results and a firing trap are public; cures are never announced.',
  // "Teams can change"
  'Players win or lose with the team they are on when the game ends.',
  // "Table rules"
  'Talk only during the Day. Anyone can claim anything, and anyone can '
    + 'lie. Never show your screen.',
]);

/**
 * One role's card in "All roles".
 *
 * @param {object} props Props.
 * @param {import('../../../shared/roles.js').RoleText} props.role Role.
 * @param {boolean} props.inGame Whether the role is in this game.
 * @returns {import('react').ReactElement} The card.
 */
function RoleInfoCard({ role, inGame }) {
  return (
    <li className={inGame ? 'role-info is-in-game' : 'role-info'}>
      <div className="role-info-head">
        <span className="role-info-name">{role.name}</span>
        {inGame && <span className="badge">In this game</span>}
      </div>
      <p>{role.summary}</p>
      <p className="role-info-ability">
        <strong>{role.uses}{role.ability ? ':' : '.'}</strong>
        {role.ability && ` ${role.ability}`}
        {role.nightStep !== null && (
          <span className="muted"> (night step {role.nightStep})</span>
        )}
      </p>
      <ul className="role-info-notes">
        {role.notes.map((note) => <li key={note}>{note}</li>)}
      </ul>
    </li>
  );
}

/**
 * @param {object} props Props.
 * @param {{ id: string, name: string, copies: number }[]} props.roleList
 *   The game's public role list, from the lobby or the game view.
 * @param {() => void} props.onClose Closes the sheet.
 * @returns {import('react').ReactElement} The sheet.
 */
export default function RolesModal({ roleList, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const inGame = new Set(roleList.map((role) => role.id));

  // A layout effect closes the dialog before React removes it, so the
  // browser puts focus back on the Roles button.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) {
      dialog.showModal();
    }
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="sheet"
      aria-labelledby={titleId}
      // Esc and the back gesture close through React state.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A tap on the backdrop lands on the dialog itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <header className="sheet-header">
        <h2 id={titleId} className="sheet-title">Roles</h2>
        <button
          type="button"
          className="button button-secondary button-inline"
          onClick={onClose}
        >
          Close
        </button>
      </header>

      <div className="sheet-body">
        <section className="sheet-section">
          <h3 className="sheet-section-title">In this game</h3>
          <RoleList roles={roleList} />
          <p className="muted">
            Converts with no special role are Regular Aliens.
          </p>
        </section>

        <section className="sheet-section">
          <h3 className="sheet-section-title">All roles</h3>
          {TEAM_GROUPS.map(([team, heading, note]) => (
            <div key={team} className="sheet-group">
              <h4 className={`sheet-group-title team-tag team-${team}`}>
                {heading}
              </h4>
              <p className="muted">{note}</p>
              <ul className="role-info-list">
                {Object.values(ROLE_INFO)
                  .filter((role) => role.team === team)
                  .map((role) => (
                    <RoleInfoCard
                      key={role.id}
                      role={role}
                      inGame={inGame.has(role.id)}
                    />
                  ))}
              </ul>
            </div>
          ))}
        </section>

        <section className="sheet-section">
          <h3 className="sheet-section-title">Night order</h3>
          <p className="muted">
            Everyone acts at the same time. When the night ends, actions
            resolve in this order, so earlier steps can change later ones.
          </p>
          <ol className="night-order">
            {NIGHT_ORDER.map(({ step, label, note }) => (
              <li key={step}>
                <span className="night-order-label">{label}</span>
                {note && <span className="night-order-note muted">{note}</span>}
              </li>
            ))}
          </ol>
          <p className="muted">
            A role can&apos;t act on the night it&apos;s handed out. Its
            first action is the following night.
          </p>
        </section>

        <section className="sheet-section">
          <h3 className="sheet-section-title">Rules</h3>
          <ul className="rules-list">
            {RULES.map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
        </section>
      </div>
    </dialog>
  );
}
