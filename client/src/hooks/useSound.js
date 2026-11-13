/**
 * @file Background music and the phase-change chime, with settings saved on
 * this phone: music and sound effects each have an on/off switch and a
 * volume. Sound goes through the Web Audio API, so the volume sliders work
 * everywhere; iPhones ignore a page's volume setting on plain audio.
 * Browsers only allow sound after the player has touched the page, so
 * nothing plays until the first tap or key press after the page loads. The
 * music fades out at the end of the clip and back in at its start, so the
 * loop doesn't jump, and fades in whenever it starts or resumes. The
 * chime marks phase changes only, which every player sees at the same
 * moment, so a sound never gives away private news.
 *
 * @version 1.0
 */

import { useEffect, useRef, useSyncExternalStore } from "react";
import musicUrl from "../assets/audio/bgm.mp3";
import chimeUrl from "../assets/audio/phase-change.mp3";

/** How many times the chime plays, back to back, on each phase change. */
export const PHASE_ALERT_PLAYS = 1;
/** Volume levels, 0 to 1, until the player moves a slider. */
const DEFAULT_MUSIC_VOLUME = 1;
const DEFAULT_SFX_VOLUME = 1;
/** Seconds the music takes to rise from silence at the start of the clip. */
const MUSIC_FADE_IN_SECONDS = 2;
/** Seconds the music takes to fall to silence at the end of the clip. */
const MUSIC_FADE_OUT_SECONDS = 4;
/** Seconds the music takes to rise whenever it starts or resumes. */
const MUSIC_RESUME_FADE_SECONDS = 1;
/** Neither fade takes more than this share of a very short clip. */
const MAX_FADE_SHARE = 0.5;
/** A fade's two ends, as gain levels. */
const SILENT = 0;
const FULL = 1;

const SOUND_SETTINGS_KEY = "alienz.sound";
/** Taps and key presses are what browsers accept as permission to play. */
const UNLOCK_EVENTS = ["click", "keydown"];
const VISIBILITY_CHANGE = "visibilitychange";
const VISIBLE = "visible";
const RUNNING = "running";
const ENDED = "ended";
const STATE_CHANGE = "statechange";
/**
 * The music started, moved, or its length changed, so its fade is planned
 * again.
 */
const MUSIC_POSITION_EVENTS = ["playing", "seeked", "durationchange"];

const music = new Audio(musicUrl);
// No built-in loop: the music starts itself over when it ends (see
// handleMusicEnded), already faded out, so the jump can't be heard.
// The music file is the big one: only download it once it is wanted.
music.preload = "none";

/** The chime's bytes, fetched now and decoded once audio starts. */
const chimeBytes = fetch(chimeUrl)
  .then((response) => response.arrayBuffer())
  .catch(() => null);

/**
 * @param {unknown} value A saved volume.
 * @param {number} fallback Used when the saved value is missing or bad.
 * @returns {number} A volume from 0 to 1.
 */
function readVolume(value, fallback) {
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback;
}

/**
 * Reads the saved settings once at startup. Storage can be blocked
 * (private browsing, strict settings); anything missing uses the default.
 *
 * @returns {{ musicOn: boolean, sfxOn: boolean, musicVolume: number,
 *   sfxVolume: number }} The settings.
 */
function loadSettings() {
  let saved = null;
  try {
    saved = JSON.parse(window.localStorage.getItem(SOUND_SETTINGS_KEY));
  } catch {
    // Blocked or unreadable storage: use the defaults.
  }
  return {
    musicOn: saved?.musicOn !== false,
    sfxOn: saved?.sfxOn !== false,
    musicVolume: readVolume(saved?.musicVolume, DEFAULT_MUSIC_VOLUME),
    sfxVolume: readVolume(saved?.sfxVolume, DEFAULT_SFX_VOLUME),
  };
}

/** @param {object} value Settings to save. */
function saveSettings(value) {
  try {
    window.localStorage.setItem(SOUND_SETTINGS_KEY, JSON.stringify(value));
  } catch {
    // Storage is blocked. The setting still holds until the page reloads.
  }
}

let settings = loadSettings();
const listeners = new Set();

/** Web Audio pieces, created on the first tap (see setUpAudio). */
let context = null;
/** Follows the clip: up from silence at its start, down at its end. */
let loopFade = null;
/** Rises from silence each time the music starts or resumes. */
let resumeFade = null;
let musicGain = null;
let sfxGain = null;
let chimeBuffer = null;
/** Chimes playing or scheduled right now, so muting can stop them. */
let chimeSources = [];

/**
 * @param {() => void} listener Called after every settings change.
 * @returns {() => void} Unsubscribe function.
 */
function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** @returns {typeof settings} The current settings. */
function getSnapshot() {
  return settings;
}

/** @param {Partial<typeof settings>} patch Settings to change. */
function updateSettings(patch) {
  settings = { ...settings, ...patch };
  saveSettings(settings);
  listeners.forEach((listener) => listener());
}

/**
 * Ears hear loudness on a curve, so a squared level makes the middle of a
 * slider sound like half volume.
 *
 * @param {number} volume Slider level, 0 to 1.
 * @returns {number} Gain to apply.
 */
function toGain(volume) {
  return volume * volume;
}

/** Applies the saved volumes, once the audio pieces exist. */
function applyVolumes() {
  if (!context) {
    return;
  }
  musicGain.gain.value = toGain(settings.musicVolume);
  sfxGain.gain.value = toGain(settings.sfxVolume);
}

/**
 * Builds the audio pieces on the first tap: browsers warn about, and keep
 * silent, an audio context made before one. The music player feeds its
 * two fades, then the music volume; the chime plays from memory through
 * the effects volume. The fades are separate gains so that planning one
 * never cuts the other short, and neither touches the volume slider.
 */
function setUpAudio() {
  if (context) {
    return;
  }
  context = new AudioContext();
  loopFade = context.createGain();
  resumeFade = context.createGain();
  musicGain = context.createGain();
  sfxGain = context.createGain();
  // Silent until the music plays and its fades are planned.
  loopFade.gain.value = SILENT;
  resumeFade.gain.value = SILENT;
  loopFade.connect(resumeFade);
  resumeFade.connect(musicGain);
  musicGain.connect(context.destination);
  sfxGain.connect(context.destination);
  context.createMediaElementSource(music).connect(loopFade);
  // After a phone lock the audio clock can restart behind the music.
  context.addEventListener(STATE_CHANGE, scheduleLoopFade);
  applyVolumes();
  chimeBytes
    .then((bytes) => (bytes ? context.decodeAudioData(bytes) : null))
    .then((buffer) => {
      chimeBuffer = buffer;
    })
    .catch(() => {
      // An unreadable file leaves the chime silent; the game is unaffected.
    });
}

/** Asks a paused audio context (phone locked, call taken) to run again. */
function resumeAudio() {
  if (context && context.state !== RUNNING) {
    context.resume().catch(() => {
      // Not allowed without a tap; the next tap tries again.
    });
  }
}

/**
 * Plays the music when it is on, the page has been tapped, and the app is
 * on screen; pauses it otherwise (muted, backgrounded, or phone locked).
 */
function updateMusic() {
  const shouldPlay =
    settings.musicOn &&
    context !== null &&
    document.visibilityState === VISIBLE;
  if (shouldPlay) {
    if (music.paused) {
      startResumeFade();
    }
    music.play().catch(() => {
      // Refused (no tap yet) or interrupted; the next tap tries again.
    });
  } else {
    music.pause();
  }
}

/**
 * Plans the clip's fade on the audio clock from where the music is now: up
 * from silence over the first MUSIC_FADE_IN_SECONDS, full in the middle,
 * and down to silence over the last MUSIC_FADE_OUT_SECONDS, so the jump
 * from the end back to the start can't be heard. Runs again whenever the
 * position, the length (only estimated at first), or the audio clock
 * changes.
 */
function scheduleLoopFade() {
  const { duration } = music;
  if (
    !loopFade ||
    music.paused ||
    !Number.isFinite(duration) ||
    duration <= 0
  ) {
    return;
  }
  const fadeIn = Math.min(MUSIC_FADE_IN_SECONDS, duration * MAX_FADE_SHARE);
  const fadeOut = Math.min(MUSIC_FADE_OUT_SECONDS, duration * MAX_FADE_SHARE);
  const position = music.currentTime;
  const level = Math.min(
    FULL,
    position / fadeIn,
    (duration - position) / fadeOut,
  );
  // The rest of the clip as [position, level] points, joined by ramps.
  const points = [
    [fadeIn, FULL],
    [duration - fadeOut, FULL],
    [duration, SILENT],
  ];
  const now = context.currentTime;
  const { gain } = loopFade;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(Math.max(SILENT, level), now);
  points
    .filter(([at]) => at > position)
    .forEach(([at, pointLevel]) => {
      gain.linearRampToValueAtTime(pointLevel, now + at - position);
    });
}

/**
 * The music is about to start or resume (the first tap, Music turned back
 * on, the app back on screen): it rises from silence over
 * MUSIC_RESUME_FADE_SECONDS instead of cutting in. Runs just before
 * play(), because sound can come out before the "playing" event arrives.
 * When the loop starts over this only softens the first second of the
 * clip's own fade-in.
 */
function startResumeFade() {
  const now = context.currentTime;
  const { gain } = resumeFade;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(SILENT, now);
  gain.linearRampToValueAtTime(FULL, now + MUSIC_RESUME_FADE_SECONDS);
}

/** The clip ended, faded out: start it over from the beginning. */
function handleMusicEnded() {
  music.currentTime = 0;
  updateMusic();
}

/** Stops every chime that is playing or scheduled. */
function stopChime() {
  chimeSources.forEach((source) => {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  });
  chimeSources = [];
}

/**
 * Plays the chime a number of times back to back, replacing any chime
 * still playing. Does nothing before the first tap or while the audio is
 * paused by the phone.
 *
 * @param {number} times How many times to play it.
 */
function playChime(times) {
  if (!chimeBuffer || context?.state !== RUNNING) {
    return;
  }
  stopChime();
  const start = context.currentTime;
  for (let index = 0; index < times; index += 1) {
    const source = context.createBufferSource();
    source.buffer = chimeBuffer;
    source.connect(sfxGain);
    source.start(start + index * chimeBuffer.duration);
    chimeSources.push(source);
  }
}

/** Runs on every tap or key press: the browser now allows sound. */
function handleUnlock() {
  setUpAudio();
  resumeAudio();
  updateMusic();
}

/** Pauses the music in the background and picks it up on return. */
function handleVisibilityChange() {
  if (document.visibilityState === VISIBLE) {
    resumeAudio();
  }
  updateMusic();
}

UNLOCK_EVENTS.forEach((type) => {
  document.addEventListener(type, handleUnlock);
});
document.addEventListener(VISIBILITY_CHANGE, handleVisibilityChange);
music.addEventListener(ENDED, handleMusicEnded);
MUSIC_POSITION_EVENTS.forEach((type) => {
  music.addEventListener(type, scheduleLoopFade);
});

if (import.meta.hot) {
  // Dev only: silence this audio before hot reload creates new players.
  import.meta.hot.dispose(() => {
    UNLOCK_EVENTS.forEach((type) => {
      document.removeEventListener(type, handleUnlock);
    });
    document.removeEventListener(VISIBILITY_CHANGE, handleVisibilityChange);
    music.pause();
    context?.close();
  });
}

/**
 * Plays the phase-change chime PHASE_ALERT_PLAYS times, unless sound
 * effects are off. A new phase change cuts off the last one's chime.
 */
export function playPhaseAlert() {
  if (settings.sfxOn) {
    playChime(PHASE_ALERT_PLAYS);
  }
}

/** Plays the chime once at the current level, so a player can hear it. */
export function previewChime() {
  if (settings.sfxOn) {
    playChime(1);
  }
}

/** @param {boolean} musicOn Whether the background music should play. */
export function setMusicOn(musicOn) {
  updateSettings({ musicOn });
  updateMusic();
}

/** @param {boolean} sfxOn Whether sound effects should play. */
export function setSfxOn(sfxOn) {
  updateSettings({ sfxOn });
  if (!sfxOn) {
    stopChime();
  }
}

/** @param {number} musicVolume Music level, 0 to 1. */
export function setMusicVolume(musicVolume) {
  updateSettings({ musicVolume });
  applyVolumes();
}

/** @param {number} sfxVolume Sound effects level, 0 to 1. */
export function setSfxVolume(sfxVolume) {
  updateSettings({ sfxVolume });
  applyVolumes();
}

/**
 * Reads the sound settings. Safe to call from any number of components;
 * they all share the same audio.
 *
 * @returns {{ musicOn: boolean, sfxOn: boolean, musicVolume: number,
 *   sfxVolume: number, setMusicOn: Function, setSfxOn: Function,
 *   setMusicVolume: Function, setSfxVolume: Function,
 *   previewChime: Function }} The settings, their setters, and a preview.
 */
export function useSound() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  return {
    ...snapshot,
    setMusicOn,
    setSfxOn,
    setMusicVolume,
    setSfxVolume,
    previewChime,
  };
}

/**
 * Plays the phase-change chime whenever the game moves to a new phase:
 * each Night (including the first, when the game starts), Dawn, Day, Vote,
 * and Game Over. Nothing plays for updates inside a phase (votes, players
 * coming and going) or when the game view goes away (lobby, kicked). After
 * a reload the browser blocks sound until the next tap, so rejoining a game
 * in progress stays silent. Call once, near the top of the app.
 *
 * @param {object|null} view The current game view, or null.
 */
export function usePhaseAlert(view) {
  const phaseKey = view ? `${view.gameId}:${view.round}:${view.phase}` : null;
  // undefined until the first render, so mounting never counts as a change.
  const lastPhaseKey = useRef(undefined);

  useEffect(() => {
    const previous = lastPhaseKey.current;
    lastPhaseKey.current = phaseKey;
    if (previous !== undefined && phaseKey !== null && phaseKey !== previous) {
      playPhaseAlert();
    }
  }, [phaseKey]);
}
