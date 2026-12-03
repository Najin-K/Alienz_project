/**
 * @file Player-facing role info shared by the server and the client: role
 * ids, names, teams, and the text the Roles sheet shows (summary, ability,
 * uses, night step, notes), plus the night order. Rule data (copies,
 * pairing, availability) stays on the server in server/src/game/roles.js.
 *
 * This is display text. The rulebook (Alienz Master Rules: "Head Alien",
 * "Alien roles", "Human roles", "Night resolution order") is the source of
 * truth; when it changes, update this file to match. Numbers in the text
 * (three picks, two nights, 100 characters, 20%) are the rulebook
 * defaults also kept in server/src/game/constants.js.
 *
 * @version 1.0
 */

import { TEAMS } from "./game.js";

/** Role ids. */
export const ROLES = Object.freeze({
  HEAD_ALIEN: "headAlien",
  REGULAR_ALIEN: "regularAlien",
  HIVE_MIND: "hiveMind",
  JAMMER: "jammer",
  HYPNOTIST: "hypnotist",
  INCUBATOR: "incubator",
  CIVILIAN: "civilian",
  TINFOIL_HATTER: "tinfoilHatter",
  CONSPIRACY_THEORIST: "conspiracyTheorist",
  DOCTOR: "doctor",
  TWINS: "twins",
  HUNTER: "hunter",
  RADIO_OPERATOR: "radioOperator",
});

/** How often a role acts, as shown on the Roles sheet. */
const USES = Object.freeze({
  EACH_NIGHT: "Each night",
  ONCE: "Once per game",
  ABDUCTION_NIGHTS: "On abduction nights",
  EVERY_DAWN: "Every dawn",
  NONE: "No night action",
});

/**
 * @typedef {object} RoleText
 * @property {string} id Role id.
 * @property {string} name Display name.
 * @property {string} team TEAMS value.
 * @property {string} summary One-line description for players.
 * @property {string|null} ability What the role does, or null if nothing.
 * @property {string} uses How often it acts.
 * @property {number|null} nightStep Its step in NIGHT_ORDER, if any.
 * @property {string[]} notes Limits, immunities, and who is told what.
 */

/** @type {Readonly<Record<string, RoleText>>} In catalog order. */
export const ROLE_INFO = Object.freeze({
  [ROLES.HEAD_ALIEN]: {
    id: ROLES.HEAD_ALIEN,
    name: "Head Alien",
    team: TEAMS.ALIENS,
    summary:
      "The original alien. On abduction nights you may turn humans " +
      "into aliens. Humans win if they catch you.",
    ability: "Abduct humans and pick each new alien's role.",
    uses: USES.ABDUCTION_NIGHTS,
    nightStep: 4,
    notes: [
      "Pace: every other night at 5 to 6 players (from Night 1), one per " +
        "night at 7 to 15, two per night at 16 to 20. You may skip.",
      "Knows every alien and the role each one holds.",
      "Immune to the Doctor's heal and the Jammer.",
      "Told when an abduction is blocked. Never learns a target's old " +
        "role.",
      "Caught by a vote or by the Hunter's trap.",
    ],
  },
  [ROLES.REGULAR_ALIEN]: {
    id: ROLES.REGULAR_ALIEN,
    name: "Regular Alien",
    team: TEAMS.ALIENS,
    summary: "An alien with no ability. Help the aliens take the majority.",
    ability: null,
    uses: USES.NONE,
    nightStep: null,
    notes: [
      "A convert with no special role. A hatched egg makes one too.",
      "Gets the fake night button.",
    ],
  },
  [ROLES.HIVE_MIND]: {
    id: ROLES.HIVE_MIND,
    name: "Hive Mind",
    team: TEAMS.ALIENS,
    summary: "Each night you may send one anonymous message to every alien.",
    ability:
      "Write one anonymous message, up to 100 characters, to every " + "alien.",
    uses: USES.EACH_NIGHT,
    nightStep: 10,
    notes: [
      "One-way: aliens can't reply.",
      "Delivered at dawn, including to players converted that night.",
      "The Radio Operator gets it too, through static.",
      "If cured, that night's message still goes out as a last message.",
      "Always comes with the Radio Operator.",
    ],
  },
  [ROLES.JAMMER]: {
    id: ROLES.JAMMER,
    name: "Jammer",
    team: TEAMS.ALIENS,
    summary: "Each night, jam a player. A jammed human's night action fails.",
    ability: "Jam one player.",
    uses: USES.EACH_NIGHT,
    nightStep: 1,
    notes: [
      "Can't pick the same player two nights in a row.",
      "The target is told they were jammed, but not by whom.",
      "No effect on aliens, including the Head. Can't jam the Hunter's " +
        "trap.",
    ],
  },
  [ROLES.HYPNOTIST]: {
    id: ROLES.HYPNOTIST,
    name: "Hypnotist",
    team: TEAMS.ALIENS,
    summary:
      "Once per game, hypnotize a player. Their next vote copies " + "yours.",
    ability: "Hypnotize one player.",
    uses: USES.ONCE,
    nightStep: 6,
    notes: [
      "At the next vote, their ballot copies yours, even onto themselves.",
      "If you abstain, they abstain too.",
      "The victim is told at dawn.",
      "A hat blocks it, and the use isn't spent.",
    ],
  },
  [ROLES.INCUBATOR]: {
    id: ROLES.INCUBATOR,
    name: "Incubator",
    team: TEAMS.ALIENS,
    summary:
      "Once per game, plant an egg. It turns its carrier into an " +
      "alien two nights later.",
    ability: "Plant an egg in one player.",
    uses: USES.ONCE,
    nightStep: 5,
    notes: [
      "An egg planted on Night N hatches at the end of Night N+2.",
      "The carrier is told and counts as human until it hatches.",
      "Only a Doctor's heal removes an egg.",
      "A hat or an alien target means it doesn't take. The use isn't " +
        "spent, but you must pick someone else next time.",
      "If the carrier is abducted first, the egg is wasted.",
    ],
  },
  [ROLES.CIVILIAN]: {
    id: ROLES.CIVILIAN,
    name: "Civilian",
    team: TEAMS.HUMANS,
    summary: "A human with no ability. Find the Head Alien.",
    ability: null,
    uses: USES.NONE,
    nightStep: null,
    notes: [
      "Every human without a role is a Civilian.",
      "Gets the fake night button.",
    ],
  },
  [ROLES.TINFOIL_HATTER]: {
    id: ROLES.TINFOIL_HATTER,
    name: "Tinfoil Hatter",
    team: TEAMS.HUMANS,
    summary:
      "Each night, put a hat on a player. A hat blocks abduction, " +
      "eggs, and hypnosis that night.",
    ability: "Put a hat on one player, including yourself.",
    uses: USES.EACH_NIGHT,
    nightStep: 2,
    notes: [
      "Can't pick the same player more than 2 nights in a row.",
      "A hat doesn't stop the Hunter's trap.",
      "When a hat blocks an abduction, the protected player is told.",
    ],
  },
  [ROLES.CONSPIRACY_THEORIST]: {
    id: ROLES.CONSPIRACY_THEORIST,
    name: "Conspiracy Theorist",
    team: TEAMS.HUMANS,
    summary:
      "Each night, pick three other players and learn how many of " +
      "them are aliens.",
    ability:
      "Check three other players and learn how many are aliens " + "(0 to 3).",
    uses: USES.EACH_NIGHT,
    nightStep: 7,
    notes: [
      "Can't include yourself. Repeats from earlier nights are allowed.",
      "Checks before the Doctor heals, so a cure that night doesn't show.",
      "An egg carrier counts as human until it hatches.",
      "Only you see the result.",
    ],
  },
  [ROLES.DOCTOR]: {
    id: ROLES.DOCTOR,
    name: "Doctor",
    team: TEAMS.HUMANS,
    summary:
      "Each night, heal a player. A heal cures an alien and removes " +
      "an egg.",
    ability: "Heal one player, including yourself.",
    uses: USES.EACH_NIGHT,
    nightStep: 8,
    notes: [
      "Can't heal the same player two nights in a row.",
      "Does nothing on the Head, or on a human without an egg.",
      "Nothing is announced. The cured player is told; you aren't told " +
        "the result.",
      "A cured player gets their old role back and can't be abducted the " +
        "next round.",
    ],
  },
  [ROLES.TWINS]: {
    id: ROLES.TWINS,
    name: "Twins",
    team: TEAMS.HUMANS,
    summary:
      "You and your twin know each other. You are told if your twin " +
      "is converted.",
    ability: null,
    uses: USES.NONE,
    nightStep: null,
    notes: [
      "Always one pair.",
      "If your twin is converted, you're told at dawn, but not how.",
      "A planted egg or a cure doesn't trigger the alert.",
    ],
  },
  [ROLES.HUNTER]: {
    id: ROLES.HUNTER,
    name: "Hunter",
    team: TEAMS.HUMANS,
    summary:
      "Once per game, set a trap at night. If the Head abducts you " +
      "that night, humans win.",
    ability: "Set your one trap tonight, or wait.",
    uses: USES.ONCE,
    nightStep: 3,
    notes: [
      "If the Head tries to abduct you that night, humans win on the spot " +
        "and the Head is revealed.",
      "Fires even under a hat. Can't be jammed.",
      "Only the Head's abduction triggers it.",
    ],
  },
  [ROLES.RADIO_OPERATOR]: {
    id: ROLES.RADIO_OPERATOR,
    name: "Radio Operator",
    team: TEAMS.HUMANS,
    summary: "You overhear the Hive Mind's messages through radio static.",
    ability:
      "Receive the Hive Mind's message with about 20% of its " +
      "letters blacked out.",
    uses: USES.EVERY_DAWN,
    nightStep: 10,
    notes: [
      "Each Radio Operator gets different blanks, so two can compare notes.",
      "Told on nights when no message was sent.",
      "A jammed Radio Operator gets only static.",
      "Always comes with the Hive Mind.",
    ],
  },
});

/**
 * @typedef {object} NightStep
 * @property {number} step Position in the order, from 1.
 * @property {string} label What happens.
 * @property {string|null} note Why the position matters, if it does.
 */

/**
 * The order night actions resolve in when the timer ends. Rulebook "Night
 * resolution order". Display copy only: the server applies this order in
 * resolveNight (server/src/game/night.js); change both together.
 *
 * @type {readonly NightStep[]}
 */
export const NIGHT_ORDER = Object.freeze([
  {
    step: 1,
    label: "Jammer jams a player",
    note:
      "First, so a jammed human's action fails even though it was " + "sent.",
  },
  {
    step: 2,
    label: "Tinfoil Hatter puts on a hat",
    note: "Before the abduction, egg, and hypnosis it blocks.",
  },
  {
    step: 3,
    label: "Hunter sets the trap",
    note: "Before the Head acts, so abducting the Hunter springs it.",
  },
  {
    step: 4,
    label: "Head Alien abducts",
    note: "A trap ends the game here. A hat or a safe round blocks it.",
  },
  {
    step: 5,
    label: "Incubator plants an egg",
    note:
      "After abductions, so an egg on someone just abducted doesn't " + "take.",
  },
  {
    step: 6,
    label: "Hypnotist hypnotizes a player",
    note: null,
  },
  {
    step: 7,
    label: "Conspiracy Theorist checks three players",
    note: "Before the Doctor, so a cure that night doesn't show.",
  },
  {
    step: 8,
    label: "Doctor heals a player",
    note: "Before eggs hatch, so a heal removes an egg due tonight.",
  },
  {
    step: 9,
    label: "Eggs due tonight hatch",
    note: null,
  },
  {
    step: 10,
    label: "Dawn",
    note:
      "Private news goes out, and the Hive Mind message reaches every " +
      "alien and the Radio Operator.",
  },
]);
