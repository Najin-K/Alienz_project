/**
 * @file Night: secret actions, no talking (rulebook "Round structure").
 * Everyone sees the same prompt: pick up to N players, or skip. It is the
 * Head's abduction on abduction nights and the fake button for everyone
 * else, so a glance at a screen gives nothing away. Picks can change until
 * dawn.
 * @author Kevin Tran
 * @version 1.0
 */

import { useState } from 'react';
import Countdown from '../components/Countdown.jsx';
import HostSkipButton from '../components/HostSkipButton.jsx';
import PlayerPicker from '../components/PlayerPicker.jsx';
import RoleCard from '../components/RoleCard.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';
import { errorMessage } from '../errorMessages.js';

const ONE_TARGET = 1;

/**
 * Works out the new picks after a tap: tapping a pick removes it; with
 * one pick allowed a tap replaces it; at the limit the oldest pick goes.
 *
 * @param {string[]} picks Current picks.
 * @param {string} playerId Tapped player.
 * @param {number} maxTargets Most picks allowed.
 * @returns {string[]} New picks.
 */
function togglePick(picks, playerId, maxTargets) {
  if (picks.includes(playerId)) {
    return picks.filter((id) => id !== playerId);
  }
  if (maxTargets === ONE_TARGET) {
    return [playerId];
  }
  const kept = picks.length >= maxTargets ? picks.slice(1) : picks;
  return [...kept, playerId];
}

/**
 * @param {number} maxTargets Most picks allowed.
 * @returns {string} Heading for the prompt.
 */
function heading(maxTargets) {
  return maxTargets === ONE_TARGET
    ? 'Choose a player'
    : `Choose up to ${maxTargets} players`;
}

/**
 * @param {object} props Props from useGame.
 * @param {object} props.view This player's game view.
 * @param {number} props.receivedAt When the view arrived.
 * @param {(kind: string, targetIds: string[]) => Promise<object>}
 *   props.nightAction Sends the night action.
 * @param {() => Promise<object>} props.skipPhase Host: end the night now.
 * @returns {import('react').ReactElement} The screen.
 */
export default function NightScreen({
  view,
  receivedAt,
  nightAction,
  skipPhase,
}) {
  const [error, setError] = useState(null);
  const { prompt, submitted } = view.night;
  const picks = submitted?.targetIds ?? [];
  const isSkipping = submitted !== null && picks.length === 0;
  const showResult = view.lastResult
    && view.lastResult.round === view.round - 1;

  /** @param {string[]} targetIds Picks to send; empty to skip. */
  async function send(targetIds) {
    setError(null);
    const reply = await nightAction(prompt.kind, targetIds);
    if (!reply.ok) {
      setError(errorMessage(reply.error));
    }
  }

  return (
    <ScreenLayout
      title={`Night ${view.round}`}
      subtitle="No talking. Keep your screen to yourself."
    >
      {showResult && (
        <p className="message message-info" role="status">
          Last vote: {view.lastResult.text}
        </p>
      )}
      <Countdown
        remainingMs={view.remainingMs}
        receivedAt={receivedAt}
        label="Dawn in"
      />
      <RoleCard me={view.me} headIntel={view.headIntel} />
      <h2 className="section-title">{heading(prompt.maxTargets)}</h2>
      <PlayerPicker
        players={prompt.targets}
        selectedIds={picks}
        selectedLabel="Chosen"
        onPick={(id) => send(togglePick(picks, id, prompt.maxTargets))}
      />
      <button
        type="button"
        className={isSkipping ? 'button button-secondary is-selected'
          : 'button button-secondary'}
        aria-pressed={isSkipping}
        onClick={() => send([])}
      >
        {isSkipping ? 'Skipping tonight' : 'Skip tonight'}
      </button>
      <p className="muted center">
        {submitted ? 'You can change this until dawn.' : 'Tap a name.'}
      </p>
      {error && (
        <p className="message message-error" role="alert">{error}</p>
      )}
      <HostSkipButton
        isHost={view.me.isHost}
        onSkip={skipPhase}
        label="Skip night (host)"
        confirmLabel="Tap again to skip the night"
      />
    </ScreenLayout>
  );
}
