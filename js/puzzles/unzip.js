// Unzip: a Zip with letters for numbers. The line has to spell a word, and nobody says which.
import {SIZES, shuffled} from './grid.js'
import {ZipLine, drawZip, validZip} from './zip.js'

export const UNZIP_LETTERS = {small: 6, medium: 8, large: 9}
/** `words` are all different-lettered words with no other anagram, so there's only one order. */
export function makeUnzip(size, words, rng = Math.random) {
  const n = SIZES[size], length = UNZIP_LETTERS[size], word = shuffled(words.filter(w => w.length === length), rng)[0]
  return {kind: 'unzip', word, ...drawZip({n, stops: length, maxStops: length, maxWalls: n + 3, tries: 60}, rng)}
}
/** Goes through letters in any order, since refusing a wrong one would give the word away. */
export class UnzipLine extends ZipLine {
  constructor(p) { super(p); this.path = [] }
  get next() { return -1 }
  get full() { return this.path.length === this.p.n ** 2 }
  /** Which letters it has been through, as places in the word. */
  get passed() { return this.path.flatMap(c => (this.order.has(c) ? [this.order.get(c)] : [])) }
  get spelled() { return this.passed.map(i => this.p.word[i]).join('') }
  get solved() { return this.full && (this.spelled === this.p.word || [...this.spelled].reverse().join('') === this.p.word) }
  can(cell) { return this.path.length > 0 && this.free(cell) }
  /** Start from this letter, unless there's already a line to lose. */
  start(cell) {
    if (this.path.length > 1 || !this.order.has(cell) || this.path[0] === cell || this.can(cell)) return false
    this.path = [cell]
    return true
  }
}
export const validUnzip = p => validZip(p) && typeof p.word === 'string' && /^[a-z]{3,16}$/.test(p.word) && p.word.length === p.nums.length && new Set(p.word).size === p.word.length
