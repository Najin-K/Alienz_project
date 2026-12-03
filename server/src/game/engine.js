/**
 * @file Pure game engine: takes a game in and returns a new game out, with
 * no sockets, timers, or I/O (CLAUDE.md section 5). The caller passes the
 * current time; the engine records deadlines and the runner acts on them.
 *
 * Covers the round loop (rulebook "Round structure"), night prompts (the
 * Head's abduction and the fake button for idle players), night
 * resolution (night.js), the vote ("Voting"), and win checks after each
 * vote (win.js).
 *
 * @version 1.0
 */

import { GAME_ERRORS, PHASES, VOTE_RESULTS } from "../../../shared/game.js";
import { VOTE_LOCK_SECONDS } from "./constants.js";
import { cryptoRandom } from "./random.js";
import { getNightPrompt, resolveNight, validateNightAction } from "./night.js";
import { DEFAULT_PHASE_SECONDS, isTimedPhase, nextPhase } from "./phases.js";
import {
  compactRoleSetup,
  dealRoles,
  deriveSettings,
  publicRoleList,
} from "./setup.js";
import { tallyVote } from "./vote.js";
import { checkWinAfterVote } from "./win.js";

const MS_PER_SECOND = 1000;
const FIRST_ROUND = 1;
/** Guards advance() against an endless loop. */
const MAX_STEPS_PER_ADVANCE = 10;

/**
 * @typedef {object} GamePlayer
 * @property {string} team TEAMS value.
 * @property {boolean} isHead Whether this is the Head Alien.
 * @property {string} role Current role id.
 * @property {string|null} humanRole Human role to restore on a cure.
 * @property {string|null} twinId The other twin, if a twin.
 * @property {number} roleSinceRound First round the role may act.
 * @property {boolean} cleared A vote missed on this player ("Voting").
 * @property {{ hypnosis: boolean, egg: boolean, trap: boolean }} spent
 *   Once-per-game
 *   abilities already used; they stay used after a cure.
 * @property {number|null} curedRound When this player was last cured.
 * @property {{ plantedRound: number, hatchRound: number }|null} egg An
 *   egg this player carries ("Incubator").
 * @property {string|null} hypnotizedBy Hypnotist whose ballot this
 *   player's next ballot copies ("Hypnotist").
 * @property {string|null} blockedEggTarget The Incubator's last target
 *   that didn't take; not allowed on the next try.
 * @property {{ round: number, kind: string, targetIds: string[] }[]}
 *   history Recent night actions, for repeat limits.
 */

/**
 * @typedef {object} Ballot
 * @property {string} [targetId] Player voted for.
 * @property {boolean} [abstain] True for an Abstain ballot.
 */

/**
 * @typedef {object} NightAction
 * @property {string} kind NIGHT_ACTIONS value.
 * @property {string[]} targetIds Chosen players; empty means skip.
 */

/**
 * @typedef {object} Game
 * @property {string} id Game id.
 * @property {string} phase PHASES value.
 * @property {number} phaseSeq Counts every phase entered, so a view can
 *   tell how many phases ago something happened.
 * @property {number} round Round number; Night N belongs to round N.
 * @property {number|null} deadline When a timed phase ends (epoch ms).
 * @property {object} settings Numbers fixed at the start; the vote
 *   threshold and alien majority change when a player is removed.
 * @property {{ roleId: string, copies: number }[]} roleList Public list.
 * @property {string[]} order Ids of the players still in the game, in
 *   lobby order. A removed player leaves `order` but keeps an entry in
 *   `players`, so older references to them still work.
 * @property {Record<string, GamePlayer>} players Players by id.
 * @property {Record<string, string>} names Display names at the start, so
 *   a removed player's name still shows.
 * @property {string[]} offlineIds Players in the game who are
 *   disconnected right now (set by the runner).
 * @property {{ playerId: string, kind: string, round: number,
 *   phaseSeq: number }[]} departures Players kicked or who left.
 * @property {{ actions: Record<string, NightAction> }} night This night.
 * @property {{ notices: Record<string, object[]> }} dawn This dawn.
 * @property {{ ballots: Record<string, Ballot>,
 *   lockDeadline: number|null }|null} vote This vote.
 * @property {{ kind: string, targetId: string|null,
 *   round: number }|null} lastResult The latest vote result (public).
 * @property {{ winner: string, reason: string,
 *   headId: string }|null} outcome How the game ended.
 * @property {string[]} alienRolesGone Alien roles cured away for good.
 * @property {{ round: number, log: object[],
 *   notices: Record<string, object[]>, vote: { ballots: Record<string,
 *   Ballot>, hypnotizedIds: string[], result: object }|null }[]} history
 *   Every round so far: the night log (nightLog.js), every player's dawn
 *   notices, and the vote's ballots. Spectators only (spectatorView.js).
 */

/**
 * @param {object} options Options.
 * @param {string} options.id New game id.
 * @param {string[]} options.playerIds Players, in lobby order.
 * @param {Record<string, number>} options.roleSetup A setup that passed
 *   checkStart.
 * @param {import('./random.js').RandomSource} options.random Random source.
 * @param {number} options.now Current time (epoch ms).
 * @param {Record<string, number>} [options.phaseSeconds] Timed phase
 *   lengths; defaults to the rulebook values.
 * @param {Record<string, string>} [options.names] Display names by id.
 * @returns {Game} A new game at Night 1 ("Round structure").
 */
export function createGame({
  id,
  playerIds,
  roleSetup,
  random,
  now,
  phaseSeconds = DEFAULT_PHASE_SECONDS,
  names = {},
}) {
  const setup = compactRoleSetup(roleSetup);
  const dealt = dealRoles(playerIds, setup, random);
  const players = Object.fromEntries(
    Object.entries(dealt).map(([playerId, player]) => [
      playerId,
      {
        ...player,
        roleSinceRound: FIRST_ROUND,
        cleared: false,
        spent: { hypnosis: false, egg: false, trap: false },
        curedRound: null,
        egg: null,
        hypnotizedBy: null,
        blockedEggTarget: null,
        history: [],
      },
    ]),
  );

  const game = {
    id,
    phase: null,
    phaseSeq: 0,
    round: FIRST_ROUND,
    deadline: null,
    settings: {
      ...deriveSettings(playerIds.length),
      phaseSeconds: { ...phaseSeconds },
      voteLockSeconds: VOTE_LOCK_SECONDS,
    },
    roleList: publicRoleList(setup),
    order: [...playerIds],
    players,
    names: Object.fromEntries(
      playerIds
        .filter((playerId) => typeof names[playerId] === "string")
        .map((playerId) => [playerId, names[playerId]]),
    ),
    offlineIds: [],
    departures: [],
    night: { actions: {} },
    dawn: { notices: {} },
    vote: null,
    lastResult: null,
    outcome: null,
    alienRolesGone: [],
    history: [],
  };
  enterPhase(game, PHASES.NIGHT, now);
  return game;
}

/**
 * Starts a phase on a game that the caller already copied.
 *
 * @param {Game} game Game to change in place.
 * @param {string} phase PHASES value.
 * @param {number} now Current time (epoch ms).
 */
export function enterPhase(game, phase, now) {
  game.phase = phase;
  game.phaseSeq += 1;
  game.deadline = isTimedPhase(phase)
    ? now + game.settings.phaseSeconds[phase] * MS_PER_SECOND
    : null;
  if (phase === PHASES.NIGHT) {
    game.night = { actions: {} };
  } else if (phase === PHASES.VOTE) {
    game.vote = { ballots: {}, lockDeadline: null };
    startLockIfReady(game, now);
  }
}

/**
 * Starts the vote's lock-in once every connected player who can vote has
 * a ballot in ("Voting"; disconnected players don't hold it up, "Lobby,
 * disconnects, and joining"). A hypnotized player can't vote, so only
 * their Hypnotist's ballot is waited for. Nothing starts while nobody is
 * connected, and a running lock-in is never restarted.
 *
 * @param {Game} game Game to change in place.
 * @param {number} now Current time (epoch ms).
 */
export function startLockIfReady(game, now) {
  if (game.phase !== PHASES.VOTE || game.vote.lockDeadline !== null) {
    return;
  }
  const offline = new Set(game.offlineIds);
  const connected = game.order.filter((id) => !offline.has(id));
  const voters = connected.filter((id) => !game.players[id].hypnotizedBy);
  if (connected.length > 0 && voters.every((id) => game.vote.ballots[id])) {
    game.vote.lockDeadline =
      now + game.settings.voteLockSeconds * MS_PER_SECOND;
  }
}

/**
 * Records which players in the game are disconnected right now. They stay
 * in the game and keep counting as players; only the vote's lock-in stops
 * waiting for them ("Lobby, disconnects, and joining").
 *
 * @param {Game} game Game.
 * @param {string[]} offlineIds Disconnected players.
 * @param {number} now Current time (epoch ms).
 * @returns {Game} The same game when nothing changed, otherwise a new one.
 */
export function setOffline(game, offlineIds, now) {
  if (game.phase === PHASES.OVER) {
    return game;
  }
  const wanted = game.order.filter((id) => offlineIds.includes(id));
  const unchanged =
    wanted.length === game.offlineIds.length &&
    wanted.every((id) => game.offlineIds.includes(id));
  if (unchanged) {
    return game;
  }
  const next = structuredClone(game);
  next.offlineIds = wanted;
  startLockIfReady(next, now);
  return next;
}

/**
 * Ends the vote: anyone who hasn't voted counts as Abstain, the result is
 * applied, and the win checks run ("Voting", "Teams and win conditions").
 * The game then ends or moves to the next round's Night.
 *
 * @param {Game} game Game to change in place.
 * @param {number} now Current time (epoch ms).
 */
function finishVote(game, now) {
  for (const playerId of game.order) {
    game.vote.ballots[playerId] ??= { abstain: true };
  }
  const hypnotizedIds = game.order.filter(
    (id) => game.players[id].hypnotizedBy,
  );
  // Hypnosis lasts for this vote only ("Hypnotist").
  for (const playerId of game.order) {
    game.players[playerId].hypnotizedBy = null;
  }
  const result = tallyVote(game);
  if (result.kind === VOTE_RESULTS.MISS) {
    // "That player keeps playing" and is now cleared (Glossary).
    game.players[result.targetId].cleared = true;
  }
  game.lastResult = { ...result, round: game.round };
  // For spectators: who voted for whom (players never see this).
  const round = game.history?.find((entry) => entry.round === game.round);
  if (round) {
    round.vote = {
      ballots: structuredClone(game.vote.ballots),
      hypnotizedIds,
      result: game.lastResult,
    };
  }

  const outcome = checkWinAfterVote(game, result);
  if (outcome) {
    game.outcome = {
      ...outcome,
      headId: game.order.find((id) => game.players[id].isHead),
    };
    enterPhase(game, PHASES.OVER, now);
    return;
  }
  game.round += 1;
  enterPhase(game, PHASES.NIGHT, now);
}

/**
 * @param {Game} game Game.
 * @param {string} playerId Player id.
 * @returns {boolean} True when the player is still in this game (not
 *   kicked and hasn't left).
 */
export function isInGame(game, playerId) {
  return game.order.includes(playerId);
}

/** What a player can do tonight; see night.js. */
export { getNightPrompt };

/**
 * Records a player's night action. A player may change it until the night
 * ends (Rule Question 8); the last one counts. No targets means skip.
 *
 * @param {Game} game Game.
 * @param {string} playerId Acting player.
 * @param {object} action { kind, targetIds, roleIds?, text? }.
 * @returns {{ game: Game } | { error: string }} New game or an error code.
 */
export function submitNightAction(game, playerId, action) {
  if (game.phase !== PHASES.NIGHT) {
    return { error: GAME_ERRORS.WRONG_PHASE };
  }
  if (!isInGame(game, playerId)) {
    return { error: GAME_ERRORS.NOT_IN_GAME };
  }
  const checked = validateNightAction(game, playerId, action);
  if (checked.error) {
    return { error: checked.error };
  }
  const next = structuredClone(game);
  next.night.actions[playerId] = checked.action;
  return { game: next };
}

/**
 * Records or changes a ballot. Any player in the game may be named,
 * including the voter and players already cleared. When every connected
 * player who can vote has a ballot in, the lock-in starts; a change during
 * the lock-in does not restart it ("Voting"). A hypnotized player can't
 * vote: their ballot copies the Hypnotist's, including Abstain and any
 * change ("Hypnotist").
 *
 * @param {Game} game Game.
 * @param {string} playerId Voter.
 * @param {Ballot} ballot { targetId } or { abstain: true }.
 * @param {number} now Current time (epoch ms).
 * @returns {{ game: Game } | { error: string }} New game or an error code.
 */
export function castVote(game, playerId, ballot, now) {
  if (game.phase !== PHASES.VOTE) {
    return { error: GAME_ERRORS.WRONG_PHASE };
  }
  if (!isInGame(game, playerId)) {
    return { error: GAME_ERRORS.NOT_IN_GAME };
  }
  if (game.players[playerId].hypnotizedBy) {
    return { error: GAME_ERRORS.HYPNOTIZED };
  }
  let recorded;
  if (ballot?.abstain === true) {
    recorded = { abstain: true };
  } else if (isInGame(game, ballot?.targetId)) {
    recorded = { targetId: ballot.targetId };
  } else {
    return { error: GAME_ERRORS.INVALID_TARGET };
  }
  const next = structuredClone(game);
  next.vote.ballots[playerId] = recorded;
  for (const victimId of next.order) {
    if (next.players[victimId].hypnotizedBy === playerId) {
      next.vote.ballots[victimId] = { ...recorded };
    }
  }
  startLockIfReady(next, now);
  return { game: next };
}

/**
 * Closes the vote at once; missing ballots count as Abstain. The caller
 * checks that the request came from the host ("Voting").
 *
 * @param {Game} game Game.
 * @param {number} now Current time (epoch ms).
 * @returns {{ game: Game } | { error: string }} New game or an error code.
 */
export function closeVote(game, now) {
  if (game.phase !== PHASES.VOTE) {
    return { error: GAME_ERRORS.WRONG_PHASE };
  }
  const next = structuredClone(game);
  finishVote(next, now);
  return { game: next };
}

/**
 * Dev only: ends the current phase at once, as if its timer had run out,
 * so a tester doesn't wait: the Night resolves (the Hunter's trap can end
 * the game) and Dawn starts, Dawn becomes Day, Day becomes the Vote, and
 * the Vote closes with missing ballots as Abstain. Not a rulebook rule
 * (the night always runs in full); the caller checks that the request
 * came from the host.
 *
 * @param {Game} game Game.
 * @param {number} now Current time (epoch ms).
 * @param {import('./random.js').RandomSource} [random] For radio static.
 * @returns {{ game: Game } | { error: string }} New game or an error code.
 */
export function skipPhase(game, now, random = cryptoRandom) {
  if (game.phase === PHASES.VOTE) {
    return closeVote(game, now);
  }
  if (!isTimedPhase(game.phase)) {
    return { error: GAME_ERRORS.WRONG_PHASE };
  }
  // The same path as the timer, so a skipped phase ends exactly as usual.
  const due = structuredClone(game);
  due.deadline = now;
  return { game: advance(due, now, random) };
}

/**
 * @param {Game} game Game.
 * @returns {number|null} The next time advance() has work to do.
 */
export function nextDeadline(game) {
  if (game.phase === PHASES.VOTE) {
    return game.vote.lockDeadline;
  }
  return game.deadline;
}

/**
 * Moves the game past every deadline that has passed: a Night resolves
 * and becomes Dawn (or ends the game if the Hunter's trap fires), other
 * timed phases end, and a vote whose lock-in ran out closes. The night
 * always runs in full.
 *
 * @param {Game} game Game.
 * @param {number} now Current time (epoch ms).
 * @param {import('./random.js').RandomSource} [random] For radio static.
 * @returns {Game} The same game if nothing was due, otherwise a new one.
 */
export function advance(game, now, random = cryptoRandom) {
  let current = game;
  for (let step = 0; step < MAX_STEPS_PER_ADVANCE; step += 1) {
    const due = nextDeadline(current);
    if (due === null || now < due) {
      break;
    }
    const next = structuredClone(current);
    if (next.phase === PHASES.VOTE) {
      finishVote(next, due);
    } else {
      const outcome =
        next.phase === PHASES.NIGHT ? resolveNight(next, random) : null;
      if (outcome) {
        // "humans win on the spot" ("Hunter").
        next.outcome = {
          ...outcome,
          headId: next.order.find((id) => next.players[id].isHead),
        };
        enterPhase(next, PHASES.OVER, due);
      } else {
        enterPhase(next, nextPhase(next.phase), due);
      }
    }
    current = next;
  }
  return current;
}
