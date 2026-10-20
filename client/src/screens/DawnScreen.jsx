/**
 * @file Dawn: private news for this player only (rulebook "Private
 * notifications"). The news sits behind TapToReveal, and players with no
 * news see the same card, so a glance gives nothing away.
 * @author Kevin Tran
 * @version 1.0
 */

import Countdown from '../components/Countdown.jsx';
import HostSkipButton from '../components/HostSkipButton.jsx';
import RoleCard from '../components/RoleCard.jsx';
import ScreenLayout from '../components/ScreenLayout.jsx';
import TapToReveal from '../components/TapToReveal.jsx';

/**
 * @param {object} props Props from useGame.
 * @param {object} props.view This player's game view.
 * @param {number} props.receivedAt When the view arrived.
 * @param {() => Promise<object>} props.skipPhase Host: end dawn now.
 * @returns {import('react').ReactElement} The screen.
 */
export default function DawnScreen({ view, receivedAt, skipPhase }) {
  const notices = view.dawn?.notices ?? [];
  return (
    <ScreenLayout title="Dawn" subtitle="Check your news in private.">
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
      <HostSkipButton
        isHost={view.me.isHost}
        onSkip={skipPhase}
        label="Skip dawn (host)"
        confirmLabel="Tap again to skip dawn"
      />
    </ScreenLayout>
  );
}
