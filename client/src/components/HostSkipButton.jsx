/**
 * @file Host-only button that ends the current phase early. It needs two
 * taps: the first asks, the second sends. Mounted per screen, so changing
 * phase clears a half-done confirm.
 * @author Kevin Tran
 * @version 1.0
 */

import { useState } from 'react';
import { errorMessage } from '../errorMessages.js';

/**
 * @param {object} props Props.
 * @param {boolean} props.isHost Whether this player is the host; renders
 *   nothing otherwise.
 * @param {() => Promise<object>} props.onSkip Sends the skip request.
 * @param {string} props.label First-tap label.
 * @param {string} props.confirmLabel Second-tap label.
 * @returns {import('react').ReactElement|null} The button, or null.
 */
export default function HostSkipButton({
  isHost,
  onSkip,
  label,
  confirmLabel,
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(null);

  if (!isHost) {
    return null;
  }

  async function confirm() {
    setConfirming(false);
    setError(null);
    const reply = await onSkip();
    if (!reply.ok) {
      setError(errorMessage(reply.error));
    }
  }

  return (
    <>
      <button
        type="button"
        className={confirming ? 'button button-secondary'
          : 'button button-ghost'}
        onClick={confirming ? confirm : () => setConfirming(true)}
      >
        {confirming ? confirmLabel : label}
      </button>
      {confirming && (
        <button type="button" className="button button-ghost"
          onClick={() => setConfirming(false)}>
          Cancel
        </button>
      )}
      {error && (
        <p className="message message-error" role="alert">{error}</p>
      )}
    </>
  );
}
