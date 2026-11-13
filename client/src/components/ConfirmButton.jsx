/**
 * @file A button that needs a second tap, so one slip can't kick a player
 * or leave the game. It never opens a browser dialog: those block the
 * whole app on phones.
 *  
 * @version 1.0
 */

import { useState } from 'react';

/**
 * @param {object} props Props.
 * @param {string} props.label First button's text.
 * @param {string} props.confirmLabel Text of the button that confirms.
 * @param {() => void} props.onConfirm Runs after the second tap.
 * @param {string} [props.note] Shown while waiting for the second tap.
 * @param {boolean} [props.inline] Size the buttons to their labels, for a
 *   list row.
 * @returns {import('react').ReactElement} The button, or the confirm and
 *   Cancel pair.
 */
export default function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  note = null,
  inline = false,
}) {
  const [confirming, setConfirming] = useState(false);
  const size = inline ? ' button-inline' : '';

  if (!confirming) {
    return (
      <button
        type="button"
        className={`button button-ghost${size}`}
        onClick={() => setConfirming(true)}
      >
        {label}
      </button>
    );
  }
  return (
    <span className={inline ? 'confirm-actions is-inline' : 'confirm-actions'}>
      {note && <span className="muted">{note}</span>}
      <button
        type="button"
        className={`button button-danger${size}`}
        onClick={() => {
          setConfirming(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </button>
      <button
        type="button"
        className={`button button-ghost${size}`}
        onClick={() => setConfirming(false)}
      >
        Cancel
      </button>
    </span>
  );
}
