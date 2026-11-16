/**
 * @file The Sound panel: an on/off button and a volume slider each for the
 * background music and the sound effects. A slider keeps its level while
 * its sound is off. Everything is saved on this phone. Opens from the
 * Sound button in every screen's header.
 *  
 * @version 1.0
 */

import { useId, useLayoutEffect, useRef } from 'react';
import { useSound } from '../hooks/useSound.js';

/** Icons share one 24-unit grid and are drawn with the text color. */
export const ICON_VIEW_BOX = '0 0 24 24';
/** Sliders show whole percents and move in steps of 5. */
const PERCENT = 100;
const SLIDER_STEP = 5;
/** Keys that move a slider; letting go of one previews the chime. */
const SLIDER_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Home', 'End', 'PageUp', 'PageDown',
]);

/** @returns {import('react').ReactElement} A pair of beamed notes. */
function MusicIcon() {
  return (
    <>
      <path d="M9 17V6l10-2v11" />
      <circle cx="6.5" cy="17" r="2.5" />
      <circle cx="16.5" cy="15" r="2.5" />
    </>
  );
}

/** @returns {import('react').ReactElement} A bell. */
function BellIcon() {
  return (
    <>
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  );
}

/**
 * One sound's row: its on/off button and its volume slider.
 *
 * @param {object} props Props.
 * @param {string} props.label The sound's name.
 * @param {import('react').ReactNode} props.icon Icon shapes.
 * @param {boolean} props.on Whether the sound is on.
 * @param {number} props.volume Its level, 0 to 1.
 * @param {() => void} props.onToggle Turns it on or off.
 * @param {(volume: number) => void} props.onVolume Sets its level.
 * @param {() => void} [props.onRelease] Called when the player lets go of
 *   the slider.
 * @returns {import('react').ReactElement} The row.
 */
function SoundRow({ label, icon, on, volume, onToggle, onVolume, onRelease }) {
  const percent = Math.round(volume * PERCENT);
  const level = on ? `${percent}%` : `Off, ${percent}%`;

  return (
    <div className="sound-row">
      <button
        type="button"
        className={`button button-secondary button-icon${on ? '' : ' is-off'}`}
        aria-label={label}
        aria-pressed={on}
        onClick={onToggle}
      >
        <svg
          className="icon"
          viewBox={ICON_VIEW_BOX}
          aria-hidden="true"
          focusable="false"
        >
          {icon}
          {!on && <path d="M4 4l16 16" />}
        </svg>
      </button>
      <div className="sound-slider">
        <div className="sound-slider-head" aria-hidden="true">
          <span>{label}</span>
          <span className="muted">{level}</span>
        </div>
        <input
          type="range"
          min="0"
          max={PERCENT}
          step={SLIDER_STEP}
          value={percent}
          aria-label={`${label} volume`}
          aria-valuetext={level}
          onChange={(event) => onVolume(Number(event.target.value) / PERCENT)}
          onPointerUp={onRelease}
          onKeyUp={(event) => {
            if (SLIDER_KEYS.has(event.key)) {
              onRelease?.();
            }
          }}
        />
      </div>
    </div>
  );
}

/**
 * @param {object} props Props.
 * @param {() => void} props.onClose Closes the panel.
 * @returns {import('react').ReactElement} The panel.
 */
export default function SoundSheet({ onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const sound = useSound();

  // A layout effect closes the dialog before React removes it, so the
  // browser puts focus back on the Sound button.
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
      className="sheet sheet-compact"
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
        <h2 id={titleId} className="sheet-title">Sound</h2>
        <button
          type="button"
          className="button button-secondary button-inline"
          onClick={onClose}
        >
          Close
        </button>
      </header>

      <div className="sheet-body sound-sheet-body">
        <SoundRow
          label="Music"
          icon={<MusicIcon />}
          on={sound.musicOn}
          volume={sound.musicVolume}
          onToggle={() => sound.setMusicOn(!sound.musicOn)}
          onVolume={sound.setMusicVolume}
        />
        <SoundRow
          label="Sound effects"
          icon={<BellIcon />}
          on={sound.sfxOn}
          volume={sound.sfxVolume}
          onToggle={() => sound.setSfxOn(!sound.sfxOn)}
          onVolume={sound.setSfxVolume}
          onRelease={sound.previewChime}
        />
        <p className="muted">Saved on this phone.</p>
      </div>
    </dialog>
  );
}
