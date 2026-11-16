/**
 * @file Host-only role picker (rulebook "Setup": the host picks which
 * roles are in the game). The server checks every change; this only sends
 * the host's choice and shows the result. Roles this build can't play yet
 * are shown as "Coming soon".
 *  
 * @version 1.0
 */

import { TEAMS } from '../../../shared/game.js';

const TEAM_HEADINGS = Object.freeze([
  [TEAMS.HUMANS, 'Human roles'],
  [TEAMS.ALIENS, 'Alien roles (the Head hands these out)'],
]);

/**
 * @param {object} props Props.
 * @param {object[]} props.options Role options from the lobby.
 * @param {Record<string, number>} props.setup Current copies by role id.
 * @param {(setup: Record<string, number>) => void} props.onChange Called
 *   with the whole new setup.
 * @param {boolean} [props.disabled] Disables every control.
 * @returns {import('react').ReactElement} The picker.
 */
export default function RolePicker({
  options,
  setup,
  onChange,
  disabled = false,
}) {
  const copiesOf = (roleId) => setup[roleId] ?? 0;

  /**
   * @param {object} option Role option.
   * @param {number} copies New copy count.
   */
  function setCopies(option, copies) {
    const next = { ...setup, [option.id]: copies };
    // Paired roles go in and out together ("Setup").
    if (option.pairedWith) {
      const partner = option.pairedWith.id;
      if (copies === 0) {
        next[partner] = 0;
      } else if (copiesOf(partner) === 0) {
        next[partner] = 1;
      }
    }
    onChange(Object.fromEntries(
      Object.entries(next).filter(([, count]) => count > 0),
    ));
  }

  return (
    <div className="role-picker">
      {TEAM_HEADINGS.map(([team, heading]) => (
        <section key={team} className="role-picker-group">
          <h3 className="field-label">{heading}</h3>
          <ul className="role-picker-list">
            {options.filter((option) => option.team === team).map((option) => {
              const copies = copiesOf(option.id);
              return (
                <li key={option.id} className="role-row">
                  <div className="role-row-text">
                    <span className="role-row-name">
                      {option.name}
                      {option.isPair && <span className="muted"> (pair)</span>}
                    </span>
                    <span className="role-row-summary muted">
                      {option.summary}
                      {option.pairedWith
                        && ` Comes with the ${option.pairedWith.name}.`}
                    </span>
                  </div>
                  {option.available ? (
                    <div className="stepper">
                      <button
                        type="button"
                        className="stepper-button"
                        aria-label={`Fewer ${option.name}`}
                        disabled={disabled || copies === 0}
                        onClick={() => setCopies(option, copies - 1)}
                      >
                        −
                      </button>
                      <span className="stepper-value" aria-live="polite">
                        {copies}
                      </span>
                      <button
                        type="button"
                        className="stepper-button"
                        aria-label={`More ${option.name}`}
                        disabled={disabled || copies >= option.maxCopies}
                        onClick={() => setCopies(option, copies + 1)}
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <span className="badge badge-muted">Coming soon</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
