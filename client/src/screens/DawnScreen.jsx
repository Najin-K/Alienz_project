/**
 * @file Dawn: private news for this player only (rulebook "Private
 * notifications"). The news sits behind TapToReveal, and players with no
 * news see the same card, so a glance gives nothing away.
 *  
 * @version 1.0
 */

import Announcements from '../components/Announcements.jsx';
import Countdown from '../components/Countdown.jsx';
import GameActions from '../components/GameActions.jsx';
import RoleCard from '../components/RoleCard.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';
import TapToReveal from '../components/TapToReveal.jsx';

/**
 * @param {object} props Props from useGame and App.
 * @param {object} props.view This player's game view.
 * @param {number} props.receivedAt When the view arrived.
 * @param {() => void} props.openPlayers Host: opens the Players page.
 * @param {() => Promise<object>} props.leaveGame Leaves the game.
 * @returns {import('react').ReactElement} The screen.
 */
export default function DawnScreen({
  view,
  receivedAt,
  openPlayers,
  leaveGame,
}) {
  const notices = view.dawn?.notices ?? [];
  return (
    <ScreenLayout
      title="Dawn"
      subtitle="Check your news in private."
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
        label="Day starts in"
      />
      <RoleCard me={view.me} headIntel={view.headIntel} />
      <TapToReveal revealLabel="Tap to read your news">
        {notices.length === 0 ? (
          <span className="notice">Nothing happened to you tonight.</span>
        ) : (
          notices.map((notice, index) => (
            <span key={index} className="notice">{notice.text}</span>
          ))
        )}
      </TapToReveal>
    </ScreenLayout>
  );
}
