/**
 * @file Screen ids, the component for each, and which screen each game
 * phase uses. App.jsx picks one from state; in dev builds, ?screen=<id>
 * previews the screens that need no game data (home, lobby).
 *
 * @version 1.0
 */

import { PHASES } from "../../../shared/game.js";
import DawnScreen from "./DawnScreen.jsx";
import DayScreen from "./DayScreen.jsx";
import GameOverScreen from "./GameOverScreen.jsx";
import HomeScreen from "./HomeScreen.jsx";
import LobbyScreen from "./LobbyScreen.jsx";
import NightScreen from "./NightScreen.jsx";
import PlayersScreen from "./PlayersScreen.jsx";
import SpectatorScreen from "./SpectatorScreen.jsx";
import VoteScreen from "./VoteScreen.jsx";

/** Screen ids. */
export const SCREEN = Object.freeze({
  HOME: "home",
  LOBBY: "lobby",
  NIGHT: "night",
  DAWN: "dawn",
  DAY: "day",
  VOTE: "vote",
  GAME_OVER: "gameOver",
  /** The host's Players page (kick), opened from any game phase. */
  PLAYERS: "players",
  /** A spectator's screen, for every phase. */
  SPECTATOR: "spectator",
});

/** Component for each screen id. */
export const SCREEN_COMPONENTS = Object.freeze({
  [SCREEN.HOME]: HomeScreen,
  [SCREEN.LOBBY]: LobbyScreen,
  [SCREEN.NIGHT]: NightScreen,
  [SCREEN.DAWN]: DawnScreen,
  [SCREEN.DAY]: DayScreen,
  [SCREEN.VOTE]: VoteScreen,
  [SCREEN.GAME_OVER]: GameOverScreen,
  [SCREEN.PLAYERS]: PlayersScreen,
  [SCREEN.SPECTATOR]: SpectatorScreen,
});


/** Screen for each game phase (rulebook "Round structure"). */
export const PHASE_SCREENS = Object.freeze({
  [PHASES.NIGHT]: SCREEN.NIGHT,
  [PHASES.DAWN]: SCREEN.DAWN,
  [PHASES.DAY]: SCREEN.DAY,
  [PHASES.VOTE]: SCREEN.VOTE,
  [PHASES.OVER]: SCREEN.GAME_OVER,
});

/** Screens that can be previewed without a running game. */
export const PREVIEWABLE_SCREENS = Object.freeze([SCREEN.HOME, SCREEN.LOBBY]);
