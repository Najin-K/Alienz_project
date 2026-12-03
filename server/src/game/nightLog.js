/**
 * @file The night log: one entry per night action saying what it did, in
 * the rulebook's "Night resolution order", plus the text for each entry
 * and for actions chosen so far. Only spectators see it (getSpectatorView);
 * players never receive it, so it can say who did what and why an action
 * failed. Pure: no I/O.
 *
 * @version 1.0
 */

import { NIGHT_ACTIONS } from "../../../shared/game.js";
import { ROLES, getRole } from "./roles.js";

/** Kinds of log entry. */
export const LOG_KINDS = Object.freeze({
  JAM: "jam",
  HAT: "hat",
  TRAP: "trap",
  ABDUCT: "abduct",
  EGG: "egg",
  HYPNOSIS: "hypnosis",
  CHECK: "check",
  HEAL: "heal",
  /** A cured Incubator's egg is removed ("Incubator"). */
  EGG_LOST: "eggLost",
  HATCH: "hatch",
  MESSAGE: "message",
  /** A player with a real action chose to do nothing with it. */
  SKIP: "skip",
});

/** How a logged action turned out. */
export const LOG_OUTCOMES = Object.freeze({
  DONE: "done",
  /** The actor was jammed, so the action failed ("Jammer"). */
  JAMMED: "jammed",
  HAT_BLOCKED: "hatBlocked",
  SAFE_ROUND: "safeRound",
  TRAP_FIRED: "trapFired",
  ALIEN_TARGET: "alienTarget",
  TOO_FEW_PICKS: "tooFewPicks",
  CURED: "cured",
  EGG_REMOVED: "eggRemoved",
  HEAD_IMMUNE: "headImmune",
  NO_EFFECT: "noEffect",
  WASTED: "wasted",
});

/** Marks a jam on a Radio Operator, who then gets only static. */
export const JAMMED_RADIO = "radio";

/** The role behind each night action, for labels. */
const ACTION_ROLES = Object.freeze({
  [NIGHT_ACTIONS.ABDUCT]: ROLES.HEAD_ALIEN,
  [NIGHT_ACTIONS.JAM]: ROLES.JAMMER,
  [NIGHT_ACTIONS.HYPNOTIZE]: ROLES.HYPNOTIST,
  [NIGHT_ACTIONS.PLANT_EGG]: ROLES.INCUBATOR,
  [NIGHT_ACTIONS.MESSAGE]: ROLES.HIVE_MIND,
  [NIGHT_ACTIONS.HAT]: ROLES.TINFOIL_HATTER,
  [NIGHT_ACTIONS.SET_TRAP]: ROLES.HUNTER,
  [NIGHT_ACTIONS.CHECK]: ROLES.CONSPIRACY_THEORIST,
  [NIGHT_ACTIONS.HEAL]: ROLES.DOCTOR,
});

/** The role whose action each log kind records. */
const LOG_ROLES = Object.freeze({
  [LOG_KINDS.ABDUCT]: ROLES.HEAD_ALIEN,
  [LOG_KINDS.JAM]: ROLES.JAMMER,
  [LOG_KINDS.HYPNOSIS]: ROLES.HYPNOTIST,
  [LOG_KINDS.EGG]: ROLES.INCUBATOR,
  [LOG_KINDS.MESSAGE]: ROLES.HIVE_MIND,
  [LOG_KINDS.HAT]: ROLES.TINFOIL_HATTER,
  [LOG_KINDS.TRAP]: ROLES.HUNTER,
  [LOG_KINDS.CHECK]: ROLES.CONSPIRACY_THEORIST,
  [LOG_KINDS.HEAL]: ROLES.DOCTOR,
});

/** What a jam stops, by the target's action ("Jammer"). */
const JAMMED_ACTION_NAMES = Object.freeze({
  [NIGHT_ACTIONS.HAT]: "hat",
  [NIGHT_ACTIONS.CHECK]: "check",
  [NIGHT_ACTIONS.HEAL]: "heal",
});

/**
 * A log entry. Players are stored by id; renderLogEntry adds names.
 *
 * @param {string} kind LOG_KINDS value.
 * @param {string|null} actorId Who acted (null for an egg event).
 * @param {string[]} targetIds Who it was aimed at.
 * @param {string} outcome LOG_OUTCOMES value.
 * @param {object} [extra] newRoleId, count, hatchRound, text, roleId, or
 *   stopped (the jammed target's action, or JAMMED_RADIO).
 * @returns {object} The entry.
 */
export function logEntry(kind, actorId, targetIds, outcome, extra = {}) {
  return { kind, actorId, targetIds: [...targetIds], outcome, ...extra };
}

/**
 * Entry for a player who had a real action and chose not to use it.
 *
 * @param {string} actorId The player.
 * @param {string} actionKind NIGHT_ACTIONS value they skipped.
 * @returns {object} The entry.
 */
export function skipEntry(actorId, actionKind) {
  return logEntry(LOG_KINDS.SKIP, actorId, [], LOG_OUTCOMES.DONE, {
    roleId: ACTION_ROLES[actionKind],
  });
}

/**
 * @param {string[]} names Names.
 * @returns {string} "A", "A and B", or "A, B, and C".
 */
function listNames(names) {
  if (names.length <= 2) {
    return names.join(" and ");
  }
  return `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
}

/** @param {number} count Aliens found. @returns {string} "1 alien". */
function aliensText(count) {
  return count === 1 ? "1 alien" : `${count} aliens`;
}

/** @param {string} roleId Role id. @returns {string} Its name. */
function roleName(roleId) {
  return getRole(roleId).name;
}

/**
 * @param {object} entry Abduction entry.
 * @param {string} actor Actor label.
 * @param {string} target Target name.
 * @returns {string} The text.
 */
function abductText(entry, actor, target) {
  const tried = `${actor} tried to abduct ${target}`;
  switch (entry.outcome) {
    case LOG_OUTCOMES.TRAP_FIRED:
      return (
        `${actor} abducted ${target}, the Hunter, and the trap fired. ` +
        "Humans win."
      );
    case LOG_OUTCOMES.HAT_BLOCKED:
      return `${tried}, but a tinfoil hat blocked it.`;
    case LOG_OUTCOMES.SAFE_ROUND:
      return `${tried}, but ${target} was safe after a cure.`;
    case LOG_OUTCOMES.ALIEN_TARGET:
      return `${tried}, but ${target} was already an alien.`;
    default:
      return (
        `${actor} abducted ${target}. ${target} is now a ` +
        `${roleName(entry.newRoleId)}.`
      );
  }
}

/**
 * @param {object} entry Egg entry.
 * @param {string} actor Actor label.
 * @param {string} target Target name.
 * @returns {string} The text.
 */
function eggText(entry, actor, target) {
  const tried = `${actor}'s egg in ${target} didn't take`;
  switch (entry.outcome) {
    case LOG_OUTCOMES.HAT_BLOCKED:
      return `${tried}: a tinfoil hat blocked it.`;
    case LOG_OUTCOMES.SAFE_ROUND:
      return `${tried}: ${target} was safe after a cure.`;
    case LOG_OUTCOMES.ALIEN_TARGET:
      return `${tried}: ${target} is an alien.`;
    default:
      return (
        `${actor} planted an egg in ${target}. It hatches at the end ` +
        `of Night ${entry.hatchRound}.`
      );
  }
}

/**
 * @param {object} entry Heal entry.
 * @param {string} actor Actor label.
 * @param {string} target Target name.
 * @returns {string} The text.
 */
function healText(entry, actor, target) {
  switch (entry.outcome) {
    case LOG_OUTCOMES.JAMMED:
      return `${actor} tried to heal ${target}, but was jammed.`;
    case LOG_OUTCOMES.CURED:
      return (
        `${actor} healed ${target}: cured, back on the human team as a ` +
        `${roleName(entry.newRoleId)}.`
      );
    case LOG_OUTCOMES.EGG_REMOVED:
      return `${actor} healed ${target} and removed their egg.`;
    case LOG_OUTCOMES.HEAD_IMMUNE:
      return `${actor} healed ${target}, the Head Alien: no effect.`;
    default:
      return `${actor} healed ${target}: nothing to heal.`;
  }
}

/**
 * @param {object} entry Check entry.
 * @param {string} actor Actor label.
 * @param {(id: string) => string} nameOf Name lookup.
 * @returns {string} The text.
 */
function checkText(entry, actor, nameOf) {
  const names = listNames(entry.targetIds.map(nameOf));
  switch (entry.outcome) {
    case LOG_OUTCOMES.JAMMED:
      return `${actor} tried to check ${names}, but was jammed.`;
    case LOG_OUTCOMES.TOO_FEW_PICKS:
      return `${actor} picked only ${names}, so there was no check.`;
    default:
      return `${actor} checked ${names}: ${aliensText(entry.count)}.`;
  }
}

/**
 * Text for a log entry.
 *
 * @param {object} entry Stored entry.
 * @param {(id: string) => string} nameOf Name lookup.
 * @returns {string} The text.
 */
export function renderLogEntry(entry, nameOf) {
  const roleId = entry.roleId ?? LOG_ROLES[entry.kind];
  const actor = entry.actorId
    ? `${nameOf(entry.actorId)} (${roleName(roleId)})`
    : "";
  const target = entry.targetIds[0] ? nameOf(entry.targetIds[0]) : "";

  switch (entry.kind) {
    case LOG_KINDS.SKIP:
      return `${actor} chose to do nothing.`;
    case LOG_KINDS.JAM: {
      let after = "";
      if (entry.stopped === JAMMED_RADIO) {
        after = ` ${target} gets only static tonight.`;
      } else if (entry.stopped) {
        after = ` ${target}'s ${JAMMED_ACTION_NAMES[entry.stopped]} fails.`;
      }
      return `${actor} jammed ${target}.${after}`;
    }
    case LOG_KINDS.HAT:
      return entry.outcome === LOG_OUTCOMES.JAMMED
        ? `${actor} tried to put a hat on ${target}, but was jammed.`
        : `${actor} put a hat on ${target}.`;
    case LOG_KINDS.TRAP:
      return `${actor} set the trap.`;
    case LOG_KINDS.ABDUCT:
      return abductText(entry, actor, target);
    case LOG_KINDS.EGG:
      return eggText(entry, actor, target);
    case LOG_KINDS.HYPNOSIS:
      return entry.outcome === LOG_OUTCOMES.HAT_BLOCKED
        ? `${actor} tried to hypnotize ${target}, but a tinfoil hat ` +
            "blocked it."
        : `${actor} hypnotized ${target} for the next vote.`;
    case LOG_KINDS.CHECK:
      return checkText(entry, actor, nameOf);
    case LOG_KINDS.HEAL:
      return healText(entry, actor, target);
    case LOG_KINDS.EGG_LOST:
      return `The egg in ${target} is gone: the Incubator was cured.`;
    case LOG_KINDS.HATCH:
      return entry.outcome === LOG_OUTCOMES.WASTED
        ? `The egg in ${target} hatched, but ${target} was already an alien.`
        : `The egg in ${target} hatched. ${target} is now a Regular Alien.`;
    case LOG_KINDS.MESSAGE:
      return `${actor} sent the aliens a message: "${entry.text}"`;
    default:
      return "";
  }
}

/**
 * Text for a night action chosen so far, for spectators during the Night.
 * Players may change it until the Night ends.
 *
 * @param {object} action Stored night action.
 * @param {(id: string) => string} nameOf Name lookup.
 * @returns {string} What the player has picked.
 */
export function renderPlannedAction(action, nameOf) {
  const names = listNames(action.targetIds.map(nameOf));
  const none = action.targetIds.length === 0;
  switch (action.kind) {
    case NIGHT_ACTIONS.FAKE:
      return "Pressed the fake button.";
    case NIGHT_ACTIONS.SET_TRAP:
      return action.set ? "Setting the trap." : "Not setting the trap.";
    case NIGHT_ACTIONS.MESSAGE:
      return action.text
        ? `Message: "${action.text}"`
        : "Sending no message.";
    case NIGHT_ACTIONS.ABDUCT:
      return none
        ? "Not abducting tonight."
        : `Abducting ${listNames(
            action.targetIds.map(
              (id, index) =>
                `${nameOf(id)} as ${roleName(action.roleIds[index])}`,
            ),
          )}.`;
    case NIGHT_ACTIONS.JAM:
      return none ? "Jamming nobody." : `Jamming ${names}.`;
    case NIGHT_ACTIONS.HYPNOTIZE:
      return none ? "Hypnotizing nobody." : `Hypnotizing ${names}.`;
    case NIGHT_ACTIONS.PLANT_EGG:
      return none ? "Planting no egg." : `Planting an egg in ${names}.`;
    case NIGHT_ACTIONS.HAT:
      return none ? "No hat tonight." : `Hat on ${names}.`;
    case NIGHT_ACTIONS.CHECK:
      return none ? "Checking nobody." : `Checking ${names}.`;
    case NIGHT_ACTIONS.HEAL:
      return none ? "Healing nobody." : `Healing ${names}.`;
    default:
      return "";
  }
}
