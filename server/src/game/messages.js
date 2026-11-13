/**
 * @file Player-facing text the game sends: private dawn notices, public
 * vote results, and the game-over line. Wording follows the rulebook where
 * it gives exact words ("Voting": "[Name] is not the Head Alien") and the
 * wording agreed with Kevin otherwise (Rule Question 15).
 *
 * @version 1.0
 */

import {
  DEPARTURE_KINDS,
  OUTCOME_REASONS,
  VOTE_RESULTS,
} from "../../../shared/game.js";

/** Kinds of private dawn notice (rulebook "Private notifications"). */
export const NOTICE_KINDS = Object.freeze({
  ABDUCTED: "abducted",
  JAMMED: "jammed",
  EGG_PLANTED: "eggPlanted",
  EGG_DIDNT_TAKE: "eggDidntTake",
  EGG_HATCHED: "eggHatched",
  HYPNOTIZED: "hypnotized",
  HIVE_MESSAGE: "hiveMessage",
  ABDUCTION_BLOCKED: "abductionBlocked",
  HAT_PROTECTED: "hatProtected",
  HYPNOSIS_DIDNT_TAKE: "hypnosisDidntTake",
  CHECK_RESULT: "checkResult",
  CURED: "cured",
  EGG_REMOVED: "eggRemoved",
  TWIN_CONVERTED: "twinConverted",
  RADIO: "radio",
  RADIO_SILENT: "radioSilent",
});

/**
 * Jam notice. Everyone targeted gets the same words, alien or human, so
 * the notice reveals nothing and never says who did it ("Jammer").
 *
 * @returns {{ kind: string, text: string }} The notice.
 */
export function jammedNotice() {
  return { kind: NOTICE_KINDS.JAMMED, text: "You were jammed tonight." };
}

/**
 * Notice for an egg's carrier, with the countdown ("Incubator").
 *
 * @param {number} nights Nights until it hatches.
 * @param {number} hatchRound The Night it hatches at the end of.
 * @returns {{ kind: string, text: string }} The notice.
 */
export function eggPlantedNotice(nights, hatchRound) {
  return {
    kind: NOTICE_KINDS.EGG_PLANTED,
    text:
      `An egg was planted in you. It hatches in ${nights} nights, at ` +
      `the end of Night ${hatchRound}, and turns you into an alien.`,
  };
}

/**
 * Tells the Incubator only that the egg didn't take, not why
 * ("Incubator").
 *
 * @returns {{ kind: string, text: string }} The notice.
 */
export function eggDidntTakeNotice() {
  return { kind: NOTICE_KINDS.EGG_DIDNT_TAKE, text: "Your egg didn't take." };
}

/**
 * Notice for a carrier whose egg hatched ("Incubator"; "Conversion":
 * a hatched player becomes a Regular Alien).
 *
 * @param {string} roleName New role's name.
 * @returns {{ kind: string, text: string }} The notice.
 */
export function eggHatchedNotice(roleName) {
  return {
    kind: NOTICE_KINDS.EGG_HATCHED,
    text:
      "Your egg hatched. You are now on the alien team as a " +
      `${roleName}. Play for the alien win.`,
  };
}

/**
 * Notice for a hypnotized player. It doesn't say who did it
 * ("Hypnotist": the victim is told at dawn).
 *
 * @returns {{ kind: string, text: string }} The notice.
 */
export function hypnotizedNotice() {
  return {
    kind: NOTICE_KINDS.HYPNOTIZED,
    text:
      "You were hypnotized. At the next vote, your ballot copies " +
      "someone else's.",
  };
}

/**
 * The Hive Mind's anonymous message, for every alien ("Hive Mind").
 *
 * @param {string} message The message.
 * @returns {{ kind: string, text: string }} The notice.
 */
export function hiveMessageNotice(message) {
  return {
    kind: NOTICE_KINDS.HIVE_MESSAGE,
    text: `A message from the Hive Mind: "${message}"`,
  };
}

/**
 * Notice for a player abducted tonight: told how it happened and their
 * new alien role ("Conversion": "told how it happened").
 *
 * @param {string} roleName New alien role's name.
 * @returns {{ kind: string, text: string }} The notice.
 */
export function abductedNotice(roleName) {
  return {
    kind: NOTICE_KINDS.ABDUCTED,
    text:
      "You were abducted. You are now on the alien team as a " +
      `${roleName}. Play for the alien win.`,
  };
}

/**
 * Public text for a vote result.
 *
 * @param {string} kind VOTE_RESULTS value.
 * @param {string} name Voted player's name (unused for no majority).
 * @returns {string} The announcement.
 */
export function voteResultText(kind, name) {
  if (kind === VOTE_RESULTS.CAUGHT) {
    return `${name} is the Head Alien. Humans win.`;
  }
  if (kind === VOTE_RESULTS.MISS) {
    return `${name} is not the Head Alien.`;
  }
  return "Nobody reached the threshold. Nothing happens.";
}

/**
 * Public text for how the game ended.
 *
 * @param {string} reason OUTCOME_REASONS value.
 * @param {string} headName The Head's name; only used when the rulebook
 *   reveals the Head (caught by a vote or the trap, or the Head left).
 * @returns {string} The line.
 */
export function outcomeText(reason, headName) {
  if (reason === OUTCOME_REASONS.VOTE) {
    return `${headName} is the Head Alien. Humans win.`;
  }
  if (reason === OUTCOME_REASONS.TRAP) {
    return (
      `The Hunter's trap caught ${headName}, the Head Alien. ` + "Humans win."
    );
  }
  if (reason === OUTCOME_REASONS.MAJORITY) {
    return "The aliens are the majority. Aliens win.";
  }
  if (reason === OUTCOME_REASONS.HEAD_LEFT) {
    return `${headName} was the Head Alien.`;
  }
  return (
    "The mothership arrives: the Head Alien is still free after the " +
    "last round. Aliens win."
  );
}

/**
 * Public text telling everyone in the game that a player was kicked or
 * left ("Lobby, disconnects, and joining").
 *
 * @param {string} kind DEPARTURE_KINDS value.
 * @param {string} name The player's name.
 * @returns {string} The announcement.
 */
export function departureText(kind, name) {
  return kind === DEPARTURE_KINDS.KICKED
    ? `The host kicked ${name} from the game.`
    : `${name} left the game.`;
}

/** @param {string} kind NOTICE_KINDS value. @param {string} text Text. */
function notice(kind, text) {
  return { kind, text };
}

/**
 * Tells the Head an abduction was blocked, without saying why (hat or
 * safe round). Rendered with names by renderNotice.
 *
 * @param {string} targetId Player the Head tried to abduct.
 * @returns {object} The notice.
 */
export function abductionBlockedNotice(targetId) {
  return { kind: NOTICE_KINDS.ABDUCTION_BLOCKED, targetId };
}

/** @returns {object} Notice for a player whose hat stopped an abduction. */
export function hatProtectedNotice() {
  return notice(
    NOTICE_KINDS.HAT_PROTECTED,
    "Someone tried to abduct you " +
      "tonight, but a tinfoil hat protected you.",
  );
}

/** @returns {object} The Hypnotist learns only that it didn't take. */
export function hypnosisDidntTakeNotice() {
  return notice(NOTICE_KINDS.HYPNOSIS_DIDNT_TAKE, "Your hypnosis didn't take.");
}

/**
 * The Conspiracy Theorist's result. Rendered with names by renderNotice.
 *
 * @param {string[]} targetIds The three players checked.
 * @param {number} count How many of them are aliens.
 * @returns {object} The notice.
 */
export function checkResultNotice(targetIds, count) {
  return { kind: NOTICE_KINDS.CHECK_RESULT, targetIds, count };
}

/** @param {string} roleName Restored role. @returns {object} Notice. */
export function curedNotice(roleName) {
  return notice(
    NOTICE_KINDS.CURED,
    "You were cured. You are back on the " + `human team as a ${roleName}.`,
  );
}

/** @returns {object} Notice for a carrier whose egg was removed. */
export function eggRemovedNotice() {
  return notice(
    NOTICE_KINDS.EGG_REMOVED,
    "The egg inside you is gone. You are safe from it.",
  );
}

/** @returns {object} Twin alert: converted, not how ("Twins"). */
export function twinConvertedNotice() {
  return notice(
    NOTICE_KINDS.TWIN_CONVERTED,
    "Your twin was converted. They are now an alien.",
  );
}

/** @param {string} garbled Message through static. @returns {object}
 *   Radio Operator's copy of the Hive Mind message. */
export function radioNotice(garbled) {
  return notice(
    NOTICE_KINDS.RADIO,
    `Radio static picks up a Hive Mind message: "${garbled}"`,
  );
}

/** @returns {object} Radio Operator notice for a night with no message. */
export function radioSilentNotice() {
  return notice(
    NOTICE_KINDS.RADIO_SILENT,
    "Your radio picked up no Hive Mind message tonight.",
  );
}

/**
 * Text for a notice. Notices that mention players are stored with ids and
 * get their names here.
 *
 * @param {object} stored Stored notice.
 * @param {(id: string) => string} nameOf Name lookup.
 * @returns {string} The text.
 */
export function renderNotice(stored, nameOf) {
  if (stored.kind === NOTICE_KINDS.ABDUCTION_BLOCKED) {
    return `Your abduction of ${nameOf(stored.targetId)} was blocked.`;
  }
  if (stored.kind === NOTICE_KINDS.CHECK_RESULT) {
    const [a, b, c] = stored.targetIds.map(nameOf);
    const verb = stored.count === 1 ? "is an alien" : "are aliens";
    return `Of ${a}, ${b}, and ${c}: ${stored.count} ${verb}.`;
  }
  return stored.text;
}
