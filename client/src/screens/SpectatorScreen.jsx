/**
 * @file Spectator screen: one screen for every phase, for room members who
 * watch instead of play. The server sends a spectator everything (see
 * server/src/game/spectatorView.js): every player's role and team, night
 * choices as they are made, what each action did, every player's private
 * dawn news, and every ballot. Nothing here is behind a tap-to-reveal:
 * spectators aren't playing, so there is nothing of theirs to hide. The
 * host may watch too (Kevin, 2026-12-02) and gets the host's controls
 * here: the Players page (kicks), Close vote, and Play again.
 *
 * @version 1.0
 */

import { useState } from 'react';
import {
  DEPARTURE_KINDS,
  OUTCOME_REASONS,
  PHASES,
  TEAMS,
} from '../../../shared/game.js';
import Announcements from '../components/Announcements.jsx';
import Countdown from '../components/Countdown.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';
import { errorMessage } from '../errorMessages.js';

const PHASE_NAMES = Object.freeze({
  [PHASES.NIGHT]: 'Night',
  [PHASES.DAWN]: 'Dawn',
  [PHASES.DAY]: 'Day',
  [PHASES.VOTE]: 'Vote',
});
const COUNTDOWN_LABELS = Object.freeze({
  [PHASES.NIGHT]: 'Dawn in',
  [PHASES.DAWN]: 'Day starts in',
  [PHASES.DAY]: 'Vote starts in',
});
const TEAM_LABELS = Object.freeze({
  [TEAMS.HUMANS]: 'Human',
  [TEAMS.ALIENS]: 'Alien',
});
const WINNER_TITLES = Object.freeze({
  [TEAMS.HUMANS]: 'Humans win',
  [TEAMS.ALIENS]: 'Aliens win',
});
const HEAD_LEFT_TITLE = 'The Head Alien left the game';
const DEPARTED_LABELS = Object.freeze({
  [DEPARTURE_KINDS.KICKED]: 'Kicked',
  [DEPARTURE_KINDS.LEFT]: 'Left',
});
/** Endings whose text doesn't name the Head; the screen adds it. */
const UNNAMED_HEAD_ENDINGS = Object.freeze([
  OUTCOME_REASONS.MAJORITY,
  OUTCOME_REASONS.ROUND_LIMIT,
]);

/**
 * @param {object} view Spectator view.
 * @returns {string} The screen title.
 */
function titleFor(view) {
  if (view.phase !== PHASES.OVER) {
    return `${PHASE_NAMES[view.phase]} ${view.round}`;
  }
  return view.over.reason === OUTCOME_REASONS.HEAD_LEFT
    ? HEAD_LEFT_TITLE
    : WINNER_TITLES[view.over.winner];
}

/**
 * @param {object} props Props.
 * @param {object} props.player One player from the spectator view.
 * @returns {import('react').ReactElement} The row.
 */
function PlayerRow({ player }) {
  const gone = !player.inGame;
  return (
    <li className={gone || !player.connected
      ? 'player-row is-offline' : 'player-row'}>
      <span className="spectator-who">
        <span className="player-name">{player.name}</span>
        <span className="player-badges">
          {player.isHead && <span className="badge">Head</span>}
          {player.isHost && <span className="badge badge-muted">Host</span>}
          {player.isBot && <span className="badge badge-muted">Bot</span>}
          {player.cleared && <span className="badge">Cleared</span>}
          {player.egg && (
            <span className="badge badge-warning">
              Egg: {player.egg.nightsLeft} left
            </span>
          )}
          {player.hypnotized && (
            <span className="badge badge-warning">Hypnotized</span>
          )}
          {gone && (
            <span className="badge badge-warning">
              {DEPARTED_LABELS[player.departed] ?? 'Out'}
            </span>
          )}
          {!gone && !player.connected && (
            <span className="badge badge-warning">Offline</span>
          )}
        </span>
      </span>
      <span className="reveal-role">
        <span>{player.role.name}</span>
        <span className={`team-tag team-${player.team}`}>
          {TEAM_LABELS[player.team]}
        </span>
      </span>
    </li>
  );
}

/**
 * Tonight's choices so far. Players with only the fake button are listed
 * apart, folded away, since nothing they pick matters.
 *
 * @param {object} props Props.
 * @param {object[]} props.plans One entry per player in the game.
 * @returns {import('react').ReactElement} The list.
 */
function NightPlans({ plans }) {
  const active = plans.filter((plan) => !plan.idle);
  const idle = plans.filter((plan) => plan.idle);
  const pressed = idle.filter((plan) => plan.chosen).length;
  return (
    <>
      <h2 className="section-title">Tonight&apos;s choices</h2>
      <p className="muted">Players can change them until the Night ends.</p>
      <ul className="log-list">
        {active.map((plan) => (
          <li key={plan.id}
            className={plan.chosen ? 'log-item' : 'log-item is-pending'}>
            <strong>{plan.name}</strong> ({plan.role.name}): {plan.text}
          </li>
        ))}
      </ul>
      {idle.length > 0 && (
        <details className="history-round">
          <summary>
            Fake buttons ({pressed} of {idle.length} pressed)
          </summary>
          <ul className="log-list">
            {idle.map((plan) => (
              <li key={plan.id}
                className={plan.chosen ? 'log-item' : 'log-item is-pending'}>
                <strong>{plan.name}</strong> ({plan.role.name}): {plan.text}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/**
 * The vote as it stands: the tally and every ballot.
 *
 * @param {object} props Props.
 * @param {object} props.vote The view's vote section.
 * @param {number} props.receivedAt When the view arrived.
 * @returns {import('react').ReactElement} The board.
 */
function VoteBoard({ vote, receivedAt }) {
  return (
    <>
      <p className="muted">
        {vote.ballotsIn} of {vote.total} ballots in. {vote.threshold}{' '}
        votes on one name decide it.
      </p>
      <Countdown
        remainingMs={vote.lockRemainingMs}
        receivedAt={receivedAt}
        label="Vote closes in"
      />
      <h2 className="section-title">Votes so far</h2>
      {vote.tally.length === 0 ? (
        <p className="muted">Nobody has a vote yet.</p>
      ) : (
        <ul className="log-list">
          {vote.tally.map((entry) => (
            <li key={entry.id} className="log-item">
              <strong>{entry.name}</strong>: {entry.count}
            </li>
          ))}
        </ul>
      )}
      <h2 className="section-title">Ballots</h2>
      <BallotList ballots={vote.ballots} />
    </>
  );
}

/**
 * @param {object} props Props.
 * @param {{ id: string, name: string, text: string,
 *   hypnotized: boolean }[]} props.ballots Ballots by voter.
 * @returns {import('react').ReactElement} The list.
 */
function BallotList({ ballots }) {
  return (
    <ul className="log-list">
      {ballots.map((ballot) => (
        <li key={ballot.id} className="log-item">
          <strong>{ballot.name}</strong>: {ballot.text}
          {ballot.hypnotized && ' (hypnotized)'}
        </li>
      ))}
    </ul>
  );
}

/**
 * One round: what each night action did, everyone's dawn news, and the
 * vote.
 *
 * @param {object} props Props.
 * @param {object} props.entry One history entry.
 * @param {boolean} props.open Whether it starts unfolded.
 * @returns {import('react').ReactElement} The round.
 */
function RoundHistory({ entry, open }) {
  return (
    <details className="history-round" open={open}>
      <summary>Round {entry.round}</summary>
      <div className="history-body">
        <h3 className="history-title">Night {entry.round}</h3>
        {entry.log.length === 0 ? (
          <p className="muted">Nobody used an action.</p>
        ) : (
          <ol className="log-list">
            {entry.log.map((text, index) => (
              <li key={index} className="log-item">{text}</li>
            ))}
          </ol>
        )}
        <h3 className="history-title">Dawn news</h3>
        {entry.notices.length === 0 ? (
          <p className="muted">Nobody got any news.</p>
        ) : (
          <ul className="log-list">
            {entry.notices.map((notice) => (
              <li key={notice.id} className="log-item">
                <strong>{notice.name}</strong>
                {notice.texts.map((text, index) => (
                  <span key={index} className="notice">{text}</span>
                ))}
              </li>
            ))}
          </ul>
        )}
        {entry.departures.map((text, index) => (
          <p key={index} className="message message-info">{text}</p>
        ))}
        {entry.vote && (
          <>
            <h3 className="history-title">Vote</h3>
            <p className="message message-info">{entry.vote.text}</p>
            <BallotList ballots={entry.vote.ballots} />
          </>
        )}
      </div>
    </details>
  );
}

/**
 * @param {object} props Props from useGame, useLobby, and App.
 * @param {object} props.view The spectator view.
 * @param {number} props.receivedAt When the view arrived.
 * @param {() => Promise<object>} props.leaveRoom Leaves the room.
 * @param {() => Promise<object>} props.closeVote Host: close the vote now.
 * @param {() => Promise<object>} props.playAgain Host: back to the lobby.
 * @param {() => void} props.openPlayers Host: opens the Players page.
 * @returns {import('react').ReactElement} The screen.
 */
export default function SpectatorScreen({
  view,
  receivedAt,
  leaveRoom,
  closeVote,
  playAgain,
  openPlayers,
}) {
  const [error, setError] = useState(null);
  const { phase } = view;
  const isHost = view.me.isHost;

  /** @param {() => Promise<object>} action Request to send. */
  async function send(action) {
    setError(null);
    const reply = await action();
    if (!reply.ok) {
      setError(errorMessage(reply.error));
    }
  }

  let hostActions = null;
  if (isHost && phase === PHASES.OVER) {
    hostActions = (
      <button
        type="button"
        className="button button-primary"
        onClick={() => send(playAgain)}
      >
        Play again
      </button>
    );
  } else if (isHost) {
    hostActions = (
      <>
        {view.vote?.canClose && (
          <button
            type="button"
            className="button button-ghost"
            onClick={() => send(closeVote)}
          >
            Close vote now (missing votes count as Abstain)
          </button>
        )}
        <button
          type="button"
          className="button button-ghost"
          onClick={openPlayers}
        >
          Players
        </button>
      </>
    );
  }

  const footer = (
    <>
      {hostActions}
      {phase === PHASES.OVER && !isHost && (
        <p className="muted center">
          The host can start a new game in this room.
        </p>
      )}
      <button
        type="button"
        className="button button-ghost"
        onClick={() => send(leaveRoom)}
      >
        Leave room
      </button>
      {error && (
        <p className="message message-error" role="alert">{error}</p>
      )}
    </>
  );

  return (
    <ScreenLayout
      title={titleFor(view)}
      subtitle="Spectating. You see everything, so keep it to yourself."
      footer={footer}
      roleList={view.roleList}
    >
      <Announcements items={view.announcements} />
      {COUNTDOWN_LABELS[phase] && (
        <Countdown
          remainingMs={view.remainingMs}
          receivedAt={receivedAt}
          label={COUNTDOWN_LABELS[phase]}
        />
      )}
      {view.over && (
        <p className="message message-info">
          {view.over.text}
          {UNNAMED_HEAD_ENDINGS.includes(view.over.reason)
            && ` The Head Alien was ${view.over.head.name}.`}
        </p>

      )}
      {view.lastResult && phase !== PHASES.OVER && (
        <p className="message message-info">
          Last vote: {view.lastResult.text}
        </p>
      )}

      {view.night && <NightPlans plans={view.night.plans} />}
      {view.vote && <VoteBoard vote={view.vote} receivedAt={receivedAt} />}

      <h2 className="section-title">Players</h2>
      <ul className="player-list">
        {view.players.map((player) => (
          <PlayerRow key={player.id} player={player} />
        ))}
      </ul>

      <h2 className="section-title">What happened</h2>
      {view.history.length === 0 ? (
        <p className="muted">Night 1 hasn&apos;t ended yet.</p>
      ) : (
        view.history.map((entry, index) => (
          <RoundHistory key={entry.round} entry={entry} open={index === 0} />
        ))
      )}
    </ScreenLayout>
  );
}
