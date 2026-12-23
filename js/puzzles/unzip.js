// Unzip: a Zip with letters for numbers. Unscramble them to learn the order, then draw it.
import {SIZES, shuffled} from './grid.js'
import {drawZip, validZip} from './zip.js'

export const UNZIP_LETTERS = {small: 6, medium: 8, large: 9}
/** `words` are all different-lettered words with no other anagram, so there's only one order. */
export function makeUnzip(size, words, rng = Math.random) {
  const n = SIZES[size], length = UNZIP_LETTERS[size], word = shuffled(words.filter(w => w.length === length), rng)[0]
  return {kind: 'unzip', word, ...drawZip({n, stops: length, maxStops: length, maxWalls: n + 3, tries: 60}, rng)}
}
export const validUnzip = p => validZip(p) && typeof p.word === 'string' && /^[a-z]{3,16}$/.test(p.word) && p.word.length === p.nums.length && new Set(p.word).size === p.word.length
