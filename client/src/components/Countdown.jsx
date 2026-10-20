/**
 * @file Phase countdown. The server sends time remaining (not a clock
 * time), so a phone with a wrong clock still counts down correctly.
 * @author Kevin Tran
 * @version 1.0
 */

import { useEffect, useState } from 'react';

const TICK_MS = 250;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_WIDTH = 2;

/**
 * @param {object} props Props.
 * @param {number|null} props.remainingMs Time left when the view arrived.
 * @param {number} props.receivedAt When the view arrived (Date.now()).
 * @param {string} props.label Text before the time, e.g. "Dawn in".
 * @returns {import('react').ReactElement|null} The countdown, or nothing
 *   when the phase has no timer.
 */
export default function Countdown({ remainingMs, receivedAt, label }) {
  const endsAt = remainingMs === null ? null : receivedAt + remainingMs;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) {
      return undefined;
    }
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [endsAt]);

  if (endsAt === null) {
    return null;
  }
  const current = Math.max(now, receivedAt);
  const seconds = Math.max(0, Math.ceil((endsAt - current) / MS_PER_SECOND));
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = String(seconds % SECONDS_PER_MINUTE)
    .padStart(SECONDS_WIDTH, '0');

  return (
    <p className="countdown" role="timer">
      <span className="countdown-label">{label}</span>
      <span className="countdown-time">{`${minutes}:${rest}`}</span>
    </p>
  );
}
