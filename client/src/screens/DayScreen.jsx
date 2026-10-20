/**
 * @file Day: open discussion on a timer (rulebook "Round structure" and
 * "Table rules": talk only during the Day; claim anything you like).
 * @author Kevin Tran
 * @version 1.0
 */

import Countdown from '../components/Countdown.jsx';
import HostSkipButton from '../components/HostSkipButton.jsx';
import PlayerList from '../components/PlayerList.jsx';
import RoleCard from '../components/RoleCard.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';

/**
 * @param {object} props Props from useGame.
 * @param {object} props.view This player's game view.
 * @param {number} props.receivedAt When the view arrived.
 * @param {() => Promise<object>} props.skipPhase Host: start the vote now.
 * @returns {import('react').ReactElement} The screen.
 */
export default function DayScreen({ view, receivedAt, skipPhase }) {
  return (
    <ScreenLayout
      title={`Day ${view.round}`}
      subtitle="Talk it over. Anyone can claim anything, and anyone can lie."
    >
      <Countdown
        remainingMs={view.remainingMs}
        receivedAt={receivedAt}
        label="Vote starts in"
      />
      <RoleCard me={view.me} headIntel={view.headIntel} />
      <h2 className="section-title">Players</h2>
      <PlayerList players={view.players} selfId={view.me.id} />
      <HostSkipButton
        isHost={view.me.isHost}
        onSkip={skipPhase}
        label="Skip discussion (host)"
        confirmLabel="Tap again to start the vote now"
      />
    </ScreenLayout>
  );
}
