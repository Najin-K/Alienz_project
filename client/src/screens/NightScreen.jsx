/**
 * @file Night: secret actions, no talking (rulebook "Round structure").
 * Most players see the same prompt: pick up to N players, or skip. It is
 * real for roles with a night action and the fake button for everyone
 * else. The Head can also choose each new alien's role (tucked behind a
 * toggle so the screen looks like everyone else's at a glance), and the
 * Hive Mind writes a message instead. Picks can change until dawn.
 *  
 * @version 1.0
 */

import { useState } from 'react';
import { NIGHT_ACTIONS } from '../../../shared/game.js';
import Announcements from '../components/Announcements.jsx';
import Countdown from '../components/Countdown.jsx';
import GameActions from '../components/GameActions.jsx';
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
 * @param {object} prompt Night prompt.
 * @returns {string} Heading for a player-picking prompt.
 */
function heading(prompt) {
  if (prompt.exactTargets) {
    return `Choose ${prompt.exactTargets} players`;
  }
  return prompt.maxTargets === ONE_TARGET
    ? 'Choose a player'
    : `Choose up to ${prompt.maxTargets} players`;
}

/**
 * The Hunter's prompt: set the one trap tonight, or not.
 *
 * @param {object} props Props.
 * @param {object|null} props.submitted What this player sent tonight.
 * @param {(targetIds: string[], extra?: object) => void} props.send Sends.
 * @returns {import('react').ReactElement} The prompt.
 */
function TrapPrompt({ submitted, send }) {
  const isSet = submitted?.set === true;
  return (
    <>
      <h2 className="section-title">Set your trap tonight?</h2>
      <p className="muted">You have one trap. Setting it uses it up.</p>
      <button
        type="button"
        className={isSet ? 'button button-primary is-selected'
          : 'button button-primary'}
        aria-pressed={isSet}
        onClick={() => send([], { set: true })}
      >
        {isSet ? 'Trap set for tonight' : 'Set trap'}
      </button>
      <button
        type="button"
        className={submitted && !isSet ? 'button button-secondary is-selected'
          : 'button button-secondary'}
        onClick={() => send([], { set: false })}
      >
        Not tonight
      </button>
    </>
  );
}

/**
 * Player-picking prompt (fake button, abduction, jam, hypnosis, egg).
 *
 * @param {object} props Props.
 * @param {object} props.prompt The night prompt from the view.
 * @param {object|null} props.submitted What this player sent tonight.
 * @param {(targetIds: string[], extra?: object) => void} props.send Sends.
 * @param {string} props.selfId This player, marked "(you)" if listed.
 * @returns {import('react').ReactElement} The prompt.
 */
function TargetPrompt({ prompt, submitted, send, selfId }) {
  const [showRoles, setShowRoles] = useState(false);
  const picks = submitted?.targetIds ?? [];
  const isSkipping = submitted !== null && picks.length === 0;
  const roleOptions = prompt.roleOptions ?? [];
  const [defaultRole] = roleOptions;
  const canChooseRoles = prompt.kind === NIGHT_ACTIONS.ABDUCT
    && roleOptions.length > 1;

  /** Role picked for each target, keeping earlier choices. */
  const rolesFor = (targetIds) => targetIds.map((targetId) => {
    const index = picks.indexOf(targetId);
    return index >= 0 && submitted?.roleIds
      ? submitted.roleIds[index]
      : defaultRole?.id;
  });

  /** @param {string[]} targetIds New picks. */
  const sendPicks = (targetIds) => {
    send(targetIds, canChooseRoles ? { roleIds: rolesFor(targetIds) } : {});
  };

  /**
   * @param {string} targetId Target whose role changes.
   * @param {string} roleId New role.
   */
  const setRole = (targetId, roleId) => {
    send(picks, {
      roleIds: picks.map((id, index) => (id === targetId
        ? roleId
        : rolesFor(picks)[index])),
    });
  };

  const nameOf = (id) => prompt.targets.find((t) => t.id === id)?.name;

  return (
    <>
      <h2 className="section-title">
        {heading(prompt)}
      </h2>
      {prompt.exactTargets && (
        <p className="muted">
          {picks.length} of {prompt.exactTargets} chosen
          {picks.length !== prompt.exactTargets
            && ` (pick ${prompt.exactTargets} to get a result)`}
        </p>
      )}
      <PlayerPicker
        players={prompt.targets}
        selfId={selfId}
        selectedIds={picks}
        selectedLabel="Chosen"
        onPick={(id) => sendPicks(togglePick(picks, id, prompt.maxTargets))}
      />
      {canChooseRoles && picks.length > 0 && (
        <div className="role-choice">
          <button
            type="button"
            className="button button-ghost"
            aria-expanded={showRoles}
            onClick={() => setShowRoles((shown) => !shown)}
          >
            {showRoles ? 'Hide new alien roles' : 'Choose new alien roles'}
          </button>
          {showRoles && picks.map((targetId, index) => (
            <label key={targetId} className="field">
              <span className="field-label">{nameOf(targetId)} becomes</span>
              <select
                className="input"
                value={rolesFor(picks)[index]}
                onChange={(event) => setRole(targetId, event.target.value)}
              >
                {roleOptions.map((role) => (
                  <option key={role.id} value={role.id}>{role.name}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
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
    </>
  );
}

/**
 * The Hive Mind's message prompt.
 *
 * @param {object} props Props.
 * @param {object} props.prompt The night prompt from the view.
 * @param {object|null} props.submitted What this player sent tonight.
 * @param {(targetIds: string[], extra?: object) => void} props.send Sends.
 * @returns {import('react').ReactElement} The prompt.
 */
function MessagePrompt({ prompt, submitted, send }) {
  const [draft, setDraft] = useState(submitted?.text ?? '');
  return (
    <>
      <label className="field">
        <span className="field-label">
          Anonymous message to every alien (up to {prompt.charLimit})
        </span>
        <textarea
          className="input message-input"
          value={draft}
          maxLength={prompt.charLimit}
          rows={3}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <button
        type="button"
        className="button button-primary"
        disabled={draft.trim() === ''}
        onClick={() => send([], { text: draft })}
      >
        Send at dawn
      </button>
      <button
        type="button"
        className="button button-secondary"
        onClick={() => {
          setDraft('');
          send([], { text: '' });
        }}
      >
        Skip tonight
      </button>
      <p className="muted center">
        {submitted?.text
          ? `Sending at dawn: "${submitted.text}"`
          : 'Nothing will be sent unless you send a message.'}
      </p>
    </>
  );
}

/**
 * @param {object} props Props from useGame.
 * @param {object} props.view This player's game view.
 * @param {number} props.receivedAt When the view arrived.
 * @param {(kind: string, targetIds: string[], extra?: object) =>
 *   Promise<object>} props.nightAction Sends the night action.
 * @param {() => void} props.openPlayers Host: opens the Players page.
 * @param {() => Promise<object>} props.leaveGame Leaves the game.
 * @returns {import('react').ReactElement} The screen.
 */
export default function NightScreen({
  view,
  receivedAt,
  nightAction,
  openPlayers,
  leaveGame,
}) {
  const [error, setError] = useState(null);
  const { prompt, submitted } = view.night;
  const showResult = view.lastResult
    && view.lastResult.round === view.round - 1;

  /**
   * @param {string[]} targetIds Picks to send.
   * @param {object} [extra] Role picks or message text.
   */
  async function send(targetIds, extra) {
    setError(null);
    const reply = await nightAction(prompt.kind, targetIds, extra);
    if (!reply.ok) {
      setError(errorMessage(reply.error));
    }
  }

  return (
    <ScreenLayout
      title={`Night ${view.round}`}
      subtitle="No talking. Keep your screen to yourself."
      roleList={view.roleList}
      footer={(
        <GameActions
          view={view}
          openPlayers={openPlayers}
          leaveGame={leaveGame}
        />
      )}
    >
      {showResult && (
        <p className="message message-info" role="status">
          Last vote: {view.lastResult.text}
        </p>
      )}
      <Announcements items={view.announcements} />
      <Countdown
        remainingMs={view.remainingMs}
        receivedAt={receivedAt}
        label="Dawn in"
      />
      <RoleCard me={view.me} headIntel={view.headIntel} />
      {prompt.kind === NIGHT_ACTIONS.MESSAGE && (
        <MessagePrompt prompt={prompt} submitted={submitted} send={send} />
      )}
      {prompt.kind === NIGHT_ACTIONS.SET_TRAP && (
        <TrapPrompt submitted={submitted} send={send} />
      )}
      {prompt.kind !== NIGHT_ACTIONS.MESSAGE
        && prompt.kind !== NIGHT_ACTIONS.SET_TRAP && (
        <TargetPrompt
          prompt={prompt}
          submitted={submitted}
          send={send}
          selfId={view.me.id}
        />
      )}
      {error && (
        <p className="message message-error" role="alert">{error}</p>
      )}
    </ScreenLayout>
  );
}
