// The race puzzles. Each has its own file in puzzles/; this is the list, and how a race is made.
import {makeZip, validZip} from './puzzles/zip.js'
import {makePatches, validPatches} from './puzzles/patches.js'
import {makeUnzip, validUnzip} from './puzzles/unzip.js'
import {makeTango, validTango} from './puzzles/tango.js'
export * from './puzzles/zip.js'
export * from './puzzles/patches.js'
export * from './puzzles/tango.js'
export * from './puzzles/unzip.js'
export {SIZES} from './puzzles/grid.js'

export const KINDS = {
  zip: {name: 'Zip', about: 'Draw one line through every square, passing the numbers in order.'},
  patches: {name: 'Patches', about: 'Drag a rectangle over each clue, matching its shape and size. A ? can be any size.'},
  tango: {name: 'Tango', about: 'Tap for a sun, twice for a moon. Equal numbers in every row and column, never three together. = same, × different.'},
  unzip: {name: 'Unzip', about: 'Tap the letters in order to spell a word.', then: 'Now draw it in order, filling every square.'}
}
export const MAX_EACH = 5

const MAKE = {zip: makeZip, patches: makePatches, tango: makeTango}
export function makeRace({counts, size, unzip}, rng = Math.random) {
  const left = {...counts}, out = []
  let words = unzip
  while (Object.values(left).some(k => k > 0)) for (const kind of Object.keys(KINDS)) if (left[kind]-- > 0) {
    if (kind !== 'unzip') { out.push(MAKE[kind](size, rng)); continue }
    out.push(makeUnzip(size, words, rng))
    words = words.filter(w => w !== out.at(-1).word) // no word twice in a race
  }
  return out
}
const VALID = {zip: validZip, patches: validPatches, tango: validTango, unzip: validUnzip}
/** Puzzles arrive from another phone, so check every field before drawing anything. */
export const validPuzzle = p => !!p && Object.hasOwn(VALID, p.kind) && VALID[p.kind](p)
