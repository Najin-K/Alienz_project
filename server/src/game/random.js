/**
 * @file Randomness for game logic. Game functions take a random source as
 * an argument so they stay pure and tests can seed them.
 *
 * @version 1.0
 */

import { randomInt } from "node:crypto";

/**
 * @typedef {object} RandomSource
 * @property {(max: number) => number} randomInt Whole number from 0 up to,
 *   but not including, max.
 */

/** Secure random source for real games. @type {RandomSource} */
export const cryptoRandom = Object.freeze({
  randomInt: (max) => randomInt(max),
});

/** Mulberry32 constants (a small, well-known seeded generator). */
const MULBERRY_INCREMENT = 0x6d2b79f5;
const MULBERRY_SHIFT_A = 15;
const MULBERRY_SHIFT_B = 7;
const MULBERRY_SHIFT_C = 14;
const MULBERRY_OR_A = 1;
const MULBERRY_OR_B = 61;
const UINT32_RANGE = 2 ** 32;

/**
 * Repeatable random source, for tests. Not for real games.
 *
 * @param {number} seed Any whole number.
 * @returns {RandomSource} The same sequence for the same seed.
 */
export function createSeededRandom(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + MULBERRY_INCREMENT) >>> 0;
    let value = state;
    value = Math.imul(
      value ^ (value >>> MULBERRY_SHIFT_A),
      value | MULBERRY_OR_A,
    );
    value ^=
      value +
      Math.imul(value ^ (value >>> MULBERRY_SHIFT_B), value | MULBERRY_OR_B);
    return ((value ^ (value >>> MULBERRY_SHIFT_C)) >>> 0) / UINT32_RANGE;
  };
  return { randomInt: (max) => Math.floor(next() * max) };
}

/**
 * Returns a shuffled copy (Fisher-Yates).
 *
 * @template T
 * @param {T[]} items Items to shuffle.
 * @param {RandomSource} random Random source.
 * @returns {T[]} A new, shuffled array.
 */
export function shuffle(items, random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = random.randomInt(index + 1);
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}
