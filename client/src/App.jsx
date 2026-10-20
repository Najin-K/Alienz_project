/**
 * @file App root. Picks the screen from state, no router: Home when not in
 * a room, the game phase's screen when the server has sent a game view,
 * otherwise the Lobby. In dev builds, ?screen=<id> previews the screens
 * that need no game data (see screens/index.js).
 * @author Kevin Tran
 * @version 1.0
 */

import { useState } from 'react';
import DevPanel from './components/DevPanel.jsx';
import ScreenLayout from './components/ScreenLayout.jsx';
import { useGame } from './hooks/useGame.js';
import { useLobby } from './hooks/useLobby.js';
import { SESSION_STATUS } from './hooks/useSocket.js';
import {
  PHASE_SCREENS,
  PREVIEWABLE_SCREENS,
  SCREEN,
  SCREEN_COMPONENTS,
} from './screens/index.js';

const PREVIEW_PARAM = 'screen';

/**
 * Reads the dev-only screen preview from the URL. Production builds
 * always return null, and Vite strips the rest of this function.
 *
 * @returns {string|null} A screen id, or null.
 */
function readPreviewScreen() {
  if (!import.meta.env.DEV) {
    return null;
  }
  const requested = new URLSearchParams(window.location.search)
    .get(PREVIEW_PARAM);
  return PREVIEWABLE_SCREENS.includes(requested) ? requested : null;
}

/**
 * @param {string} status A SESSION_STATUS value.
 * @param {object|null} view The game view, if any.
 * @returns {string} The screen id to show.
 */
function pickScreen(status, view) {
  if (status !== SESSION_STATUS.ACTIVE) {
    return SCREEN.HOME;
  }
  return view ? PHASE_SCREENS[view.phase] : SCREEN.LOBBY;
}

/** @returns {import('react').ReactElement} The app. */
export default function App() {
  const [previewScreen] = useState(readPreviewScreen);
  const lobbyState = useLobby();
  const game = useGame();
  const { status, isConnected } = lobbyState;
  const { view } = game;

  let content;
  if (!previewScreen && status === SESSION_STATUS.RESUMING) {
    content = (
      <ScreenLayout title="Alienz">
        <p className="muted">Rejoining your room…</p>
      </ScreenLayout>
    );
  } else {
    const Screen = SCREEN_COMPONENTS[previewScreen ?? pickScreen(status, view)];
    content = <Screen {...lobbyState} {...game} />;
  }

  return (
    <>
      {!isConnected && (
        <div className="connection-banner" role="status">
          Connecting to the server…
        </div>
      )}
      {content}
      {import.meta.env.DEV && status === SESSION_STATUS.ACTIVE && (
        // A new key per game clears the last game's "Show all roles" list.
        <DevPanel
          key={view?.gameId ?? 'lobby'}
          inGame={Boolean(view)}
          dev={game.dev}
        />
      )}
    </>
  );
}
