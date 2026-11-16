/**
 * @file The Sound button in every screen's header. It opens the Sound
 * panel (music and sound effects: on/off and volume). The speaker is
 * crossed out when both sounds are off.
 *  
 * @version 1.0
 */

import { useState } from 'react';
import { useSound } from '../hooks/useSound.js';
import SoundSheet, { ICON_VIEW_BOX } from './SoundSheet.jsx';

/** @returns {import('react').ReactElement} The button and its panel. */
export default function SoundButton() {
  const [isOpen, setIsOpen] = useState(false);
  const { musicOn, sfxOn } = useSound();
  const allOff = !musicOn && !sfxOn;

  return (
    <>
      <button
        type="button"
        className={`button button-secondary button-icon${
          allOff ? ' is-off' : ''}`}
        aria-label="Sound"
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
      >
        <svg
          className="icon"
          viewBox={ICON_VIEW_BOX}
          aria-hidden="true"
          focusable="false"
        >
          <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" />
          {allOff
            ? <path d="M4 4l16 16" />
            : <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />}
        </svg>
      </button>
      {isOpen && <SoundSheet onClose={() => setIsOpen(false)} />}
    </>
  );
}
