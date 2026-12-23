// The race puzzles. Each has its own file in puzzles/; this is the list, and how a race is made.
import {scramble} from './rules.js'
import {shuffled} from './puzzles/grid.js'
import {makeZip, validZip} from './puzzles/zip.js'
import {makePatches, validPatches} from './puzzles/patches.js'
import {makeTango, validTango} from './puzzles/tango.js'
export * from './puzzles/zip.js'
export * from './puzzles/patches.js'
export * from './puzzles/tango.js'
export {SIZES} from './puzzles/grid.js'

export const KINDS = {
  zip: {name: 'Zip', about: 'Draw one line through every square, passing the numbers in order.'},
  patches: {name: 'Patches', about: 'Drag a rectangle over each clue, matching its shape and size. A ? can be any size.'},
  tango: {name: 'Tango', about: 'Tap for a sun, twice for a moon. Equal numbers in every row and column, never three together. = same, × different.'},
  anagram: {name: 'Anagram', about: 'Tap the letters to spell a nine-letter word.'}
}
export const MAX_EACH = 5

export function makeRace({counts, size, nine}, rng = Math.random) {
  const words = shuffled(nine, rng), left = {...counts}, out = []
  while (Object.values(left).some(k => k > 0)) for (const kind of Object.keys(KINDS)) if (left[kind]-- > 0) {
    if (kind === 'zip') out.push(makeZip(size, rng))
    else if (kind === 'patches') out.push(makePatches(size, rng))
    else if (kind === 'tango') out.push(makeTango(size, rng))
    else { const answer = words.pop(); out.push({kind, letters: scramble(answer, rng), answer}) }
  }
  return out
}
const VALID = {zip: validZip, patches: validPatches, tango: validTango, anagram: p => /^[a-z]{9}$/.test(p.letters) && /^[a-z]{9}$/.test(p.answer)}
/** Puzzles arrive from another phone, so check every field before drawing anything. */
export const validPuzzle = p => !!p && Object.hasOwn(VALID, p.kind) && VALID[p.kind](p)
