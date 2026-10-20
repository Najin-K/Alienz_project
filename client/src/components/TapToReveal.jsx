/**
 * @file Hides secret info until the player taps it, so people nearby
 * cannot glance at it. Tap again to hide. While hidden, the secret is not
 * rendered at all.
 * @author Kevin Tran
 * @version 1.0
 */

import { useState } from 'react';

/**
 * @param {object} props Props.
 * @param {import('react').ReactNode} props.children The secret content.
 * @param {string} [props.revealLabel] Hint shown while hidden.
 * @param {string} [props.hideLabel] Hint shown while revealed.
 * @returns {import('react').ReactElement} The reveal card.
 */
export default function TapToReveal({
  children,
  revealLabel = 'Tap to reveal',
  hideLabel = 'Tap to hide',
}) {
  const [isRevealed, setIsRevealed] = useState(false);

  return (
    <button
      type="button"
      className={isRevealed ? 'tap-reveal is-revealed' : 'tap-reveal'}
      aria-expanded={isRevealed}
      onClick={() => setIsRevealed((revealed) => !revealed)}
    >
      {isRevealed && <span className="tap-reveal-content">{children}</span>}
      <span className="tap-reveal-hint">
        {isRevealed ? hideLabel : revealLabel}
      </span>
    </button>
  );
}
