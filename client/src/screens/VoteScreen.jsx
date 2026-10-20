/**
 * @file Vote: pick a name or Abstain (rulebook "Voting"). Votes can change
 * until the vote closes. It closes 5 seconds after every connected player
 * has voted, or when the host closes it. Only your own ballot and a count
 * are shown.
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

/**
 * @param {object} props Props from useGame.
 * @param {object} props.view This player's game view.
 * @param {number} props.receivedAt When the view arrived.
 * @param {(targetId: string) => Promise<object>} props.castVote Vote.
 * @param {() => Promise<object>} props.abstain Vote Abstain.
 * @param {() => Promise<object>} props.closeVote Host: close now.
 * @returns {import('react').ReactElement} The screen.
 */
export default function VoteScreen({
  view,
  receivedAt,
  castVote,
  abstain,
  closeVote,
}) {
  const [error, setError] = useState(null);
  const { vote } = view;
  const myBallot = vote.myBallot;

  /** @param {() => Promise<object>} action Request to send. */
  async function send(action) {
    setError(null);
    const reply = await action();
    if (!reply.ok) {
      setError(errorMessage(reply.error));
    }
  }

  const footer = vote.canClose ? (
    <HostSkipButton
      isHost
      onSkip={closeVote}
      label="Close vote now (missing votes count as Abstain)"
      confirmLabel="Tap again to close the vote"
    />
  ) : null;

  return (
    <ScreenLayout
      title="Vote"
      subtitle={`Who is the Head Alien? A name needs ${vote.threshold} `
        + 'votes (more than half of all players).'}
      footer={footer}
    >
      <p className="center" aria-live="polite">
        {vote.ballotsIn} of {vote.total} voted
      </p>
      <Countdown
        remainingMs={vote.lockRemainingMs}
        receivedAt={receivedAt}
        label="Vote closes in"
      />
      <RoleCard me={view.me} headIntel={view.headIntel} />
      <PlayerPicker
        players={view.players}
        selfId={view.me.id}
        selectedIds={myBallot?.targetId ? [myBallot.targetId] : []}
        selectedLabel="Your vote"
        onPick={(targetId) => send(() => castVote(targetId))}
      />
      <button
        type="button"
        className={myBallot?.abstain
          ? 'button button-secondary is-selected'
          : 'button button-secondary'}
        aria-pressed={Boolean(myBallot?.abstain)}
        onClick={() => send(abstain)}
      >
        {myBallot?.abstain ? 'Abstaining' : 'Abstain'}
      </button>
      <p className="muted center">
        {myBallot ? 'You can change your vote until it closes.'
          : 'Everyone must vote.'}
      </p>
      {error && (
        <p className="message message-error" role="alert">{error}</p>
      )}
    </ScreenLayout>
  );
}
