/**
 * @file Day: open discussion on a timer (rulebook "Round structure" and
 * "Table rules": talk only during the Day; claim anything you like).
 *  
 * @version 1.0
 */

import Announcements from '../components/Announcements.jsx';
import Countdown from '../components/Countdown.jsx';
import GameActions from '../components/GameActions.jsx';
import PlayerList from '../components/PlayerList.jsx';
import RoleCard from '../components/RoleCard.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';

/**
 * @param {object} props Props from useGame and App.
 * @param {object} props.view This player's game view.
 * @param {number} props.receivedAt When the view arrived.
 * @param {() => void} props.openPlayers Host: opens the Players page.
 * @param {() => Promise<object>} props.leaveGame Leaves the game.
 * @returns {import('react').ReactElement} The screen.
 */
export default function DayScreen({
  view,
  receivedAt,
  openPlayers,
  leaveGame,
}) {
  return (
    <ScreenLayout
      title={`Day ${view.round}`}
      subtitle="Talk it over. Anyone can claim anything, and anyone can lie."
      roleList={view.roleList}
      footer={(
        <GameActions
          view={view}
          openPlayers={openPlayers}
          leaveGame={leaveGame}
        />
      )}
    >
      <Announcements items={view.announcements} />
      <Countdown
        remainingMs={view.remainingMs}
        receivedAt={receivedAt}
        label="Vote starts in"
      />
      <RoleCard me={view.me} headIntel={view.headIntel} />
      <h2 className="section-title">Players</h2>
      <PlayerList players={view.players} selfId={view.me.id} />
    </ScreenLayout>
  );
}
