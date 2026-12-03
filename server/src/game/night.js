/**
 * @file Night rules: what each player may do tonight, checking a submitted
 * action, and resolving the night at its end in the rulebook's order.
 * Rulebook sections "Night resolution order", "Head Alien", "Alien roles",
 * "Human roles", and "Conversion, curing, and role changes".
 *
 * Steps apply in order, so a later step sees what earlier steps did (Rule
 * Question 1). An action chosen during the night still goes through even
 * if its player was converted earlier that night (Kevin, 2026-10-12).
 * Pure: the caller passes a copy and a random source.
 *
 * @version 1.0
 */

import {
  GAME_ERRORS,
  NIGHT_ACTIONS,
  OUTCOME_REASONS,
  TEAMS,
} from "../../../shared/game.js";
import {
  CONSPIRACY_PICKS,
  CURED_SAFE_ROUNDS,
  DOCTOR_MAX_REPEAT,
  HATTER_MAX_REPEAT,
  HIVE_MIND_CHAR_LIMIT,
  INCUBATION_NIGHTS,
  JAMMER_MAX_REPEAT,
  RADIO_STATIC_PERCENT,
} from "./constants.js";
import {
  abductedNotice,
  abductionBlockedNotice,
  checkResultNotice,
  curedNotice,
  eggDidntTakeNotice,
  eggHatchedNotice,
  eggPlantedNotice,
  eggRemovedNotice,
  hatProtectedNotice,
  hiveMessageNotice,
  hypnosisDidntTakeNotice,
  hypnotizedNotice,
  jammedNotice,
  radioNotice,
  radioSilentNotice,
  twinConvertedNotice,
} from "./messages.js";
import {
  JAMMED_RADIO,
  LOG_KINDS,
  LOG_OUTCOMES,
  logEntry,
  skipEntry,
} from "./nightLog.js";
import { shuffle } from "./random.js";
import { ROLES, getRole } from "./roles.js";

const FIRST_NIGHT = 1;
const ONE_TARGET = 1;
const NO_TARGETS = 0;
const PERCENT = 100;
/** A jammed Radio Operator gets only static ("Radio Operator"). */
const ALL_STATIC_PERCENT = 100;
const STATIC_MARK = "_";
const LETTER = /\p{L}/u;
/** Night actions kept per player: enough for the longest repeat rule. */
const HISTORY_LENGTH = Math.max(
  HATTER_MAX_REPEAT,
  JAMMER_MAX_REPEAT,
  DOCTOR_MAX_REPEAT,
);
/** Human night actions a jam makes fail ("Jammer"; the trap can't be). */
const JAMMABLE = new Set([
  NIGHT_ACTIONS.HAT,
  NIGHT_ACTIONS.CHECK,
  NIGHT_ACTIONS.HEAL,
]);
const WHITESPACE_RUN = /\s+/g;
const CONTROL_CHARACTERS = /\p{Cc}/gu;

/**
 * Abduction nights start with Night 1 and repeat every abductionInterval
 * nights ("Conversion": every other night at 5 to 6 players).
 *
 * @param {object} game Game.
 * @returns {boolean} True when the Head may abduct tonight.
 */
export function isAbductionNight(game) {
  return (game.round - FIRST_NIGHT) % game.settings.abductionInterval === 0;
}

/**
 * Players the Head may abduct: humans other than the Head (Glossary,
 * "Abduct"; Rule Question 3).
 *
 * @param {object} game Game.
 * @param {string} headId The Head's id.
 * @returns {string[]} Valid targets, in lobby order.
 */
export function abductionTargetIds(game, headId) {
  return game.order.filter(
    (id) => id !== headId && game.players[id].team === TEAMS.HUMANS,
  );
}

/**
 * Roles the Head may give a new alien: Regular Alien, or an enabled alien
 * role nobody holds and that wasn't cured away ("Conversion"; "Healing":
 * a cured alien's role is gone for the rest of the game).
 *
 * @param {object} game Game.
 * @returns {string[]} Role ids, Regular Alien first.
 */
export function availableAlienRoles(game) {
  const held = new Set(game.order.map((id) => game.players[id].role));
  const gone = new Set(game.alienRolesGone);
  const enabled = game.roleList
    .map(({ roleId }) => roleId)
    .filter(
      (roleId) =>
        roleId !== ROLES.HEAD_ALIEN && getRole(roleId).team === TEAMS.ALIENS,
    );
  return [
    ROLES.REGULAR_ALIEN,
    ...enabled.filter((roleId) => !held.has(roleId) && !gone.has(roleId)),
  ];
}

/**
 * Targets a player may not pick tonight because they picked them with this
 * action on each of the last `maxRepeat` nights.
 *
 * @param {object} player Game player.
 * @param {string} kind NIGHT_ACTIONS value.
 * @param {number} round Tonight's round.
 * @param {number} maxRepeat Nights in a row allowed.
 * @returns {Set<string>} Blocked targets.
 */
function repeatBlocked(player, kind, round, maxRepeat) {
  const picksOn = (night) =>
    new Set(
      player.history.find(
        (entry) => entry.round === night && entry.kind === kind,
      )?.targetIds ?? [],
    );
  let blocked = picksOn(round - 1);
  for (let back = 2; back <= maxRepeat; back += 1) {
    const earlier = picksOn(round - back);
    blocked = new Set([...blocked].filter((id) => earlier.has(id)));
  }
  return blocked;
}

/**
 * What a player can do tonight. Players with nothing to do (no ability, a
 * spent ability, a role handed out tonight, the Head on a night without
 * abductions, the Radio Operator) get the fake button: it looks like a
 * real action and does nothing ("Round structure"; Rule Question 7).
 *
 * @param {object} game Game at Night.
 * @param {string} playerId Player id.
 * @returns {{ kind: string, targetIds: string[], maxTargets: number,
 *   exactTargets?: number, roleOptions?: string[], charLimit?: number }}
 *   The prompt.
 */
export function getNightPrompt(game, playerId) {
  const player = game.players[playerId];
  const everyone = game.order;
  const others = everyone.filter((id) => id !== playerId);
  const fake = {
    kind: NIGHT_ACTIONS.FAKE,
    targetIds: others,
    maxTargets: game.settings.abductionsPerNight,
  };
  // "A role can't act on the night it's handed out."
  if (player.roleSinceRound > game.round) {
    return fake;
  }
  if (player.isHead) {
    return isAbductionNight(game)
      ? {
          kind: NIGHT_ACTIONS.ABDUCT,
          targetIds: abductionTargetIds(game, playerId),
          maxTargets: game.settings.abductionsPerNight,
          roleOptions: availableAlienRoles(game),
        }
      : fake;
  }
  const pickOne = (kind, pool, maxRepeat = 0) => {
    const blocked = maxRepeat
      ? repeatBlocked(player, kind, game.round, maxRepeat)
      : new Set();
    return {
      kind,
      targetIds: pool.filter((id) => !blocked.has(id)),
      maxTargets: ONE_TARGET,
    };
  };
  switch (player.role) {
    case ROLES.JAMMER:
      return pickOne(NIGHT_ACTIONS.JAM, others, JAMMER_MAX_REPEAT);
    case ROLES.HYPNOTIST:
      return player.spent.hypnosis
        ? fake
        : pickOne(NIGHT_ACTIONS.HYPNOTIZE, others);
    case ROLES.INCUBATOR:
      return player.spent.egg
        ? fake
        : pickOne(
            NIGHT_ACTIONS.PLANT_EGG,
            others.filter((id) => id !== player.blockedEggTarget),
          );
    case ROLES.HIVE_MIND:
      return {
        kind: NIGHT_ACTIONS.MESSAGE,
        targetIds: [],
        maxTargets: NO_TARGETS,
        charLimit: HIVE_MIND_CHAR_LIMIT,
      };
    case ROLES.TINFOIL_HATTER:
      // "including themselves"
      return pickOne(NIGHT_ACTIONS.HAT, everyone, HATTER_MAX_REPEAT);
    case ROLES.HUNTER:
      return player.spent.trap
        ? fake
        : {
            kind: NIGHT_ACTIONS.SET_TRAP,
            targetIds: [],
            maxTargets: NO_TARGETS,
          };
    case ROLES.CONSPIRACY_THEORIST:
      return {
        kind: NIGHT_ACTIONS.CHECK,
        targetIds: others,
        maxTargets: CONSPIRACY_PICKS,
        exactTargets: CONSPIRACY_PICKS,
      };
    case ROLES.DOCTOR:
      // "including themselves"
      return pickOne(NIGHT_ACTIONS.HEAL, everyone, DOCTOR_MAX_REPEAT);
    default:
      return fake;
  }
}

/**
 * @param {unknown} value Typed message.
 * @returns {string} One line, no control characters, trimmed.
 */
function cleanMessage(value) {
  return typeof value === "string"
    ? value.replace(WHITESPACE_RUN, " ").replace(CONTROL_CHARACTERS, "").trim()
    : "";
}

/**
 * Checks a submitted night action against the player's prompt. A
 * Conspiracy Theorist may save 0 to 3 picks; only 3 make a check.
 *
 * @param {object} game Game at Night.
 * @param {string} playerId Acting player.
 * @param {object} action { kind, targetIds, roleIds?, text?, set? }.
 * @returns {{ action: object } | { error: string }} The cleaned action, or
 *   an error code.
 */
export function validateNightAction(game, playerId, action) {
  const prompt = getNightPrompt(game, playerId);
  if (action?.kind !== prompt.kind) {
    return { error: GAME_ERRORS.INVALID_ACTION };
  }
  if (prompt.kind === NIGHT_ACTIONS.MESSAGE) {
    const text = cleanMessage(action.text);
    if (text.length > prompt.charLimit) {
      return { error: GAME_ERRORS.MESSAGE_TOO_LONG };
    }
    return { action: { kind: prompt.kind, targetIds: [], text } };
  }
  if (prompt.kind === NIGHT_ACTIONS.SET_TRAP) {
    return {
      action: { kind: prompt.kind, targetIds: [], set: action.set === true },
    };
  }

  const { targetIds } = action;
  const validTargets =
    Array.isArray(targetIds) &&
    targetIds.length <= prompt.maxTargets &&
    new Set(targetIds).size === targetIds.length &&
    targetIds.every((id) => prompt.targetIds.includes(id));
  if (!validTargets) {
    return { error: GAME_ERRORS.INVALID_TARGET };
  }
  if (prompt.kind !== NIGHT_ACTIONS.ABDUCT) {
    return { action: { kind: prompt.kind, targetIds: [...targetIds] } };
  }

  const roleIds = action.roleIds ?? targetIds.map(() => ROLES.REGULAR_ALIEN);
  const special = Array.isArray(roleIds)
    ? roleIds.filter((id) => id !== ROLES.REGULAR_ALIEN)
    : [];
  const validRoles =
    Array.isArray(roleIds) &&
    roleIds.length === targetIds.length &&
    roleIds.every((id) => prompt.roleOptions.includes(id)) &&
    new Set(special).size === special.length;
  if (!validRoles) {
    return { error: GAME_ERRORS.INVALID_ROLE_CHOICE };
  }
  return {
    action: {
      kind: prompt.kind,
      targetIds: [...targetIds],
      roleIds: [...roleIds],
    },
  };
}

/**
 * Blacks out a share of a message's letters with "_", at random positions
 * for each Radio Operator ("Radio Operator").
 *
 * @param {string} text Message.
 * @param {number} percent Share of letters to black out.
 * @param {import('./random.js').RandomSource} random Random source.
 * @returns {string} The garbled message.
 */
export function garble(text, percent, random) {
  const chars = [...text];
  const letters = chars
    .map((char, index) => (LETTER.test(char) ? index : -1))
    .filter((index) => index >= 0);
  const count = Math.round((letters.length * percent) / PERCENT);
  for (const index of shuffle(letters, random).slice(0, count)) {
    chars[index] = STATIC_MARK;
  }
  return chars.join("");
}

/**
 * @param {object} player Game player.
 * @param {number} round Tonight's round.
 * @returns {boolean} True during a cured player's safe round(s).
 */
function inSafeRound(player, round) {
  return (
    player.curedRound !== null &&
    round > player.curedRound &&
    round <= player.curedRound + CURED_SAFE_ROUNDS
  );
}

/**
 * Adds tonight to the game's history, which only spectators see: the
 * night log and every player's dawn notices. The vote fills in `vote`.
 *
 * @param {object} game Game to change in place.
 * @param {object[]} log Tonight's log entries (nightLog.js).
 * @param {Record<string, object[]>} notices Tonight's notices by player.
 */
function addHistory(game, log, notices) {
  game.history ??= [];
  game.history.push({ round: game.round, log, notices, vote: null });
}

/**
 * Resolves the night that just ended, in "Night resolution order", and
 * writes each player's private dawn notices. Changes the game in place;
 * the caller passes a copy. The Roles sheet shows this order from
 * NIGHT_ORDER in shared/roles.js; change both together. Each step also
 * writes what it did to the night log in game.history (spectators only).
 *
 * @param {object} game Game at the end of its Night.
 * @param {import('./random.js').RandomSource} random For radio static.
 * @returns {{ winner: string, reason: string }|null} An outcome when the
 *   Hunter's trap fires (the game ends on the spot), otherwise null.
 */
export function resolveNight(game, random) {
  /** @type {Record<string, object[]>} */
  const notices = {};
  const notify = (playerId, notice) => {
    (notices[playerId] ??= []).push(notice);
  };
  /** @type {object[]} */
  const log = [];
  const record = (entry) => {
    log.push(entry);
  };
  const { players, round } = game;
  const actions = Object.entries(game.night.actions);
  const byKind = (kind) => actions.filter(([, action]) => action.kind === kind);
  const O = LOG_OUTCOMES;

  /**
   * Converts a player; a converted twin's partner is told ("Twins"), if
   * the partner is still in the game.
   */
  const convert = (playerId, roleId) => {
    const player = players[playerId];
    const twinId = player.role === ROLES.TWINS ? player.twinId : null;
    player.team = TEAMS.ALIENS;
    player.role = roleId;
    player.roleSinceRound = round + 1;
    if (
      twinId &&
      game.order.includes(twinId) &&
      players[twinId].role === ROLES.TWINS
    ) {
      notify(twinId, twinConvertedNotice());
    }
  };

  /** Removes eggs a cured Incubator planted ("Incubator"). */
  const removeEggsFrom = (incubatorId) => {
    for (const id of game.order) {
      if (players[id].egg?.incubatorId === incubatorId) {
        players[id].egg = null;
        notify(id, eggRemovedNotice());
        record(logEntry(LOG_KINDS.EGG_LOST, null, [id], O.DONE));
      }
    }
  };

  /**
   * A heal: cures an alien or removes an egg; nothing on the Head.
   *
   * @returns {{ outcome: string, newRoleId?: string }} What it did, for
   *   the log.
   */
  const heal = (playerId) => {
    const player = players[playerId];
    if (player.isHead) {
      return { outcome: O.HEAD_IMMUNE };
    }
    if (player.team === TEAMS.ALIENS) {
      const alienRole = player.role;
      player.team = TEAMS.HUMANS;
      player.role = player.humanRole ?? ROLES.CIVILIAN;
      player.roleSinceRound = round + 1;
      player.curedRound = round;
      if (alienRole !== ROLES.REGULAR_ALIEN) {
        game.alienRolesGone.push(alienRole);
      }
      notify(playerId, curedNotice(getRole(player.role).name));
      const cured = { outcome: O.CURED, newRoleId: player.role };
      if (alienRole === ROLES.INCUBATOR) {
        // Logged after the cure itself.
        return { ...cured, incubator: true };
      }
      return cured;
    }
    if (player.egg) {
      player.egg = null;
      notify(playerId, eggRemovedNotice());
      return { outcome: O.EGG_REMOVED };
    }
    return { outcome: O.NO_EFFECT };
  };

  const messages = byKind(NIGHT_ACTIONS.MESSAGE)
    .map(([, action]) => action.text)
    .filter((text) => text !== "");

  // Step 1: the Jammer jams a player. Everyone targeted gets the same
  // notice; a jammed human's night action fails.
  const jammed = new Set();
  for (const [jammerId, action] of byKind(NIGHT_ACTIONS.JAM)) {
    if (action.targetIds.length === 0) {
      record(skipEntry(jammerId, action.kind));
    }
    for (const targetId of action.targetIds) {
      jammed.add(targetId);
      notify(targetId, jammedNotice());
      const targetAction = game.night.actions[targetId];
      let stopped = null;
      if (JAMMABLE.has(targetAction?.kind)) {
        stopped = targetAction.kind;
      } else if (
        players[targetId].role === ROLES.RADIO_OPERATOR &&
        messages.length > 0
      ) {
        stopped = JAMMED_RADIO;
      }
      record(
        logEntry(LOG_KINDS.JAM, jammerId, [targetId], O.DONE, { stopped }),
      );
    }
  }
  const works = (playerId, action) =>
    !(JAMMABLE.has(action.kind) && jammed.has(playerId));

  // Step 2: the Tinfoil Hatter puts a hat on a player.
  const hatted = new Set();
  for (const [playerId, action] of byKind(NIGHT_ACTIONS.HAT)) {
    if (action.targetIds.length === 0) {
      record(skipEntry(playerId, action.kind));
      continue;
    }
    const ok = works(playerId, action);
    if (ok) {
      action.targetIds.forEach((id) => hatted.add(id));
    }
    record(
      logEntry(
        LOG_KINDS.HAT,
        playerId,
        action.targetIds,
        ok ? O.DONE : O.JAMMED,
      ),
    );
  }

  // Step 3: the Hunter sets the trap, if he chose to. Setting it uses it
  // up; it can't be jammed.
  const traps = new Set();
  for (const [playerId, action] of byKind(NIGHT_ACTIONS.SET_TRAP)) {
    if (action.set) {
      players[playerId].spent.trap = true;
      traps.add(playerId);
      record(logEntry(LOG_KINDS.TRAP, playerId, [], O.DONE));
    } else {
      record(skipEntry(playerId, action.kind));
    }
  }

  // Step 4: the Head abducts. A target who is the Hunter with a set trap
  // wins it for humans on the spot, hat or not. Otherwise a hat or a
  // cured player's safe round blocks it; the Head is told it was blocked.
  const headId = game.order.find((id) => players[id].isHead);
  const abduction = byKind(NIGHT_ACTIONS.ABDUCT)[0]?.[1] ?? null;
  if (abduction?.targetIds.length === 0) {
    record(skipEntry(headId, abduction.kind));
  }
  const trapped = abduction?.targetIds.find((id) => traps.has(id));
  if (trapped) {
    record(logEntry(LOG_KINDS.ABDUCT, headId, [trapped], O.TRAP_FIRED));
    game.dawn = { notices: {} };
    addHistory(game, log, {});
    return { winner: TEAMS.HUMANS, reason: OUTCOME_REASONS.TRAP };
  }
  abduction?.targetIds.forEach((targetId, index) => {
    const target = players[targetId];
    const logAbduction = (outcome, extra) =>
      record(logEntry(LOG_KINDS.ABDUCT, headId, [targetId], outcome, extra));
    if (target.team !== TEAMS.HUMANS) {
      logAbduction(O.ALIEN_TARGET);
      return;
    }
    if (hatted.has(targetId)) {
      notify(headId, abductionBlockedNotice(targetId));
      notify(targetId, hatProtectedNotice());
      logAbduction(O.HAT_BLOCKED);
      return;
    }
    if (inSafeRound(target, round)) {
      notify(headId, abductionBlockedNotice(targetId));
      logAbduction(O.SAFE_ROUND);
      return;
    }
    const chosen = abduction.roleIds[index];
    const roleId = availableAlienRoles(game).includes(chosen)
      ? chosen
      : ROLES.REGULAR_ALIEN;
    target.egg = null;
    convert(targetId, roleId);
    notify(targetId, abductedNotice(getRole(roleId).name));
    logAbduction(O.DONE, { newRoleId: roleId });
  });

  // Step 5: the Incubator plants an egg. On an alien, under a hat, or on
  // a player in a safe round it doesn't take: told only that, not spent,
  // and the next try must pick someone else (Rule Question 12).
  for (const [incubatorId, action] of byKind(NIGHT_ACTIONS.PLANT_EGG)) {
    const [targetId] = action.targetIds;
    if (!targetId) {
      record(skipEntry(incubatorId, action.kind));
      continue;
    }
    const incubator = players[incubatorId];
    const target = players[targetId];
    let blockedBy = null;
    if (target.team !== TEAMS.HUMANS) {
      blockedBy = O.ALIEN_TARGET;
    } else if (hatted.has(targetId)) {
      blockedBy = O.HAT_BLOCKED;
    } else if (inSafeRound(target, round)) {
      blockedBy = O.SAFE_ROUND;
    }
    if (blockedBy) {
      incubator.blockedEggTarget = targetId;
      notify(incubatorId, eggDidntTakeNotice());
      record(logEntry(LOG_KINDS.EGG, incubatorId, [targetId], blockedBy));
      continue;
    }
    const hatchRound = round + INCUBATION_NIGHTS;
    target.egg = { plantedRound: round, hatchRound, incubatorId };
    incubator.spent.egg = true;
    incubator.blockedEggTarget = null;
    notify(targetId, eggPlantedNotice(INCUBATION_NIGHTS, hatchRound));
    record(
      logEntry(LOG_KINDS.EGG, incubatorId, [targetId], O.DONE, {
        hatchRound,
      }),
    );
  }

  // Step 6: the Hypnotist hypnotizes a player. A hat blocks it; the use
  // isn't spent and the Hypnotist is told only that it didn't take.
  for (const [hypnotistId, action] of byKind(NIGHT_ACTIONS.HYPNOTIZE)) {
    const [victimId] = action.targetIds;
    if (!victimId) {
      record(skipEntry(hypnotistId, action.kind));
      continue;
    }
    if (hatted.has(victimId)) {
      notify(hypnotistId, hypnosisDidntTakeNotice());
      record(
        logEntry(LOG_KINDS.HYPNOSIS, hypnotistId, [victimId], O.HAT_BLOCKED),
      );
      continue;
    }
    players[victimId].hypnotizedBy = hypnotistId;
    players[hypnotistId].spent.hypnosis = true;
    notify(victimId, hypnotizedNotice());
    record(logEntry(LOG_KINDS.HYPNOSIS, hypnotistId, [victimId], O.DONE));
  }

  // Step 7: each Conspiracy Theorist checks three players and learns how
  // many are aliens. Egg carriers still count as human.
  for (const [checkerId, action] of byKind(NIGHT_ACTIONS.CHECK)) {
    const logCheck = (outcome, extra) =>
      record(
        logEntry(LOG_KINDS.CHECK, checkerId, action.targetIds, outcome, extra),
      );
    if (action.targetIds.length === 0) {
      record(skipEntry(checkerId, action.kind));
      continue;
    }
    if (!works(checkerId, action)) {
      logCheck(O.JAMMED);
      continue;
    }
    if (action.targetIds.length !== CONSPIRACY_PICKS) {
      logCheck(O.TOO_FEW_PICKS);
      continue;
    }
    const count = action.targetIds.filter(
      (id) => players[id].team === TEAMS.ALIENS,
    ).length;
    notify(checkerId, checkResultNotice(action.targetIds, count));
    logCheck(O.DONE, { count });
  }

  // Step 8: the Doctor heals a player. Nothing is announced and the
  // Doctor isn't told the result.
  for (const [doctorId, action] of byKind(NIGHT_ACTIONS.HEAL)) {
    const [targetId] = action.targetIds;
    if (!targetId) {
      record(skipEntry(doctorId, action.kind));
      continue;
    }
    if (!works(doctorId, action)) {
      record(logEntry(LOG_KINDS.HEAL, doctorId, [targetId], O.JAMMED));
      continue;
    }
    const { incubator, ...result } = heal(targetId);
    record(
      logEntry(LOG_KINDS.HEAL, doctorId, [targetId], result.outcome, result),
    );
    if (incubator) {
      removeEggsFrom(targetId);
    }
  }

  // Step 9: eggs due tonight hatch; the carrier becomes a Regular Alien.
  for (const playerId of game.order) {
    const player = players[playerId];
    if (player.egg?.hatchRound !== round) {
      continue;
    }
    player.egg = null;
    if (player.team === TEAMS.HUMANS) {
      convert(playerId, ROLES.REGULAR_ALIEN);
      notify(playerId, eggHatchedNotice(getRole(ROLES.REGULAR_ALIEN).name));
      record(logEntry(LOG_KINDS.HATCH, null, [playerId], O.DONE));
    } else {
      record(logEntry(LOG_KINDS.HATCH, null, [playerId], O.WASTED));
    }
  }

  // Step 10: dawn. The Hive Mind's message reaches every alien, including
  // tonight's converts, and every Radio Operator through static. It still
  // goes out if the Hive Mind was cured tonight.
  for (const [hiveId, action] of byKind(NIGHT_ACTIONS.MESSAGE)) {
    record(
      action.text === ""
        ? skipEntry(hiveId, action.kind)
        : logEntry(LOG_KINDS.MESSAGE, hiveId, [], O.DONE, {
            text: action.text,
          }),
    );
  }
  for (const text of messages) {
    for (const playerId of game.order) {
      if (players[playerId].team === TEAMS.ALIENS) {
        notify(playerId, hiveMessageNotice(text));
      }
    }
  }
  for (const playerId of game.order) {
    if (players[playerId].role !== ROLES.RADIO_OPERATOR) {
      continue;
    }
    if (messages.length === 0) {
      notify(playerId, radioSilentNotice());
      continue;
    }
    const percent = jammed.has(playerId)
      ? ALL_STATIC_PERCENT
      : RADIO_STATIC_PERCENT;
    for (const text of messages) {
      notify(playerId, radioNotice(garble(text, percent, random)));
    }
  }

  // Remember tonight's picks for the repeat limits.
  for (const [playerId, action] of actions) {
    players[playerId].history = [
      ...players[playerId].history,
      { round, kind: action.kind, targetIds: action.targetIds },
    ].slice(-HISTORY_LENGTH);
  }

  game.dawn = { notices };
  addHistory(game, log, notices);
  return null;
}
