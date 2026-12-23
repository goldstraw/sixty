// Tango: suns and moons, equal in every line and never three together.
import {shuffled, around, wall, isCells, isPairs} from './grid.js'

export const TANGO_SIZES = {small: 4, medium: 6, large: 8} // half suns, half moons, so always even
// The board is a list of squares: 0 sun, 1 moon, -1 empty. A sign is a pair 'a-b' of neighbours.
// Signs and given squares are stored without values, which are read from the answer.
export const linesOf = n => Array.from({length: n * 2}, (_, i) => Array.from({length: n}, (_, j) => (i < n ? i * n + j : j * n + i - n)))
const triple = (v, i) => i > 1 && v[i] >= 0 && v[i] === v[i - 1] && v[i] === v[i - 2]
export const fillings = n => Array.from({length: 2 ** n}, (_, k) => Array.from({length: n}, (_, i) => (k >> i) & 1))
  .filter(v => v.reduce((a, b) => a + b) === n / 2 && !v.some((_, i) => triple(v, i)))
/** Signs as [a, b, whether they match]. */
export const tangoSigns = ({signs, answer}) => signs.map(s => { const [a, b] = s.split('-').map(Number); return [a, b, answer[a] === answer[b]] })
export const tangoStart = ({n, given, answer}) => Array.from({length: n * n}, (_, c) => (given.includes(c) ? +answer[c] : -1))
/** Every square that is part of a broken rule. */
export function tangoFaults(n, grid, signs) {
  const bad = new Set()
  for (const line of linesOf(n)) {
    const v = line.map(c => grid[c])
    v.forEach((_, i) => { if (triple(v, i)) for (const k of [i, i - 1, i - 2]) bad.add(line[k]) })
    for (const s of [0, 1]) if (v.filter(x => x === s).length > n / 2) line.forEach((c, i) => { if (v[i] === s) bad.add(c) })
  }
  for (const [a, b, same] of signs) if (grid[a] >= 0 && grid[b] >= 0 && (grid[a] === grid[b]) !== same) { bad.add(a); bad.add(b) }
  return bad
}
/** Fills in what follows from looking at one row or column at a time, never guessing. If that
    fills the board, there is only one answer. With `once`, stops at the first line that helps. */
export function deduceTango(n, start, signs, once = false) {
  const grid = [...start], all = fillings(n), lines = linesOf(n).map(line => ({line,
    ways: all.filter(v => signs.every(([a, b, same]) => { const i = line.indexOf(a), j = line.indexOf(b); return i < 0 || j < 0 || (v[i] === v[j]) === same }))}))
  for (let more = true; more;) {
    more = false
    for (const {line, ways} of lines) {
      if (line.every(c => grid[c] >= 0)) continue
      const left = ways.filter(v => line.every((c, i) => grid[c] < 0 || grid[c] === v[i]))
      if (!left.length) return grid
      line.forEach((c, i) => { if (grid[c] < 0 && left.every(v => v[i] === left[0][i])) { grid[c] = left[0][i]; more = true } })
      if (more && once) return grid
    }
  }
  return grid
}
export function makeTango(size, rng = Math.random) {
  const n = TANGO_SIZES[size], [keep, marks] = {small: [3, 3], medium: [7, 8], large: [14, 14]}[size], all = fillings(n)
  let grid = null
  while (!grid) { // rows one at a time, starting again if the columns can't work out
    grid = []
    for (let r = 0; r < n && grid; r++) {
      const row = shuffled(all, rng).find(v => v.every((s, c) => {
        const col = [...Array.from({length: r}, (_, y) => grid[y * n + c]), s]
        return !triple(col, r) && col.filter(x => x === s).length <= n / 2
      }))
      grid = row ? [...grid, ...row] : null
    }
  }
  const pairs = around(n).flatMap((next, a) => next.filter(b => b > a).map(b => wall(a, b)))
  const p = {kind: 'tango', n, given: grid.map((_, c) => c), signs: shuffled(pairs, rng).slice(0, marks), answer: grid.join('')}
  const signs = tangoSigns(p)
  for (const c of shuffled(p.given, rng)) {
    if (p.given.length <= keep) break
    const given = p.given.filter(d => d !== c)
    if (!deduceTango(n, tangoStart({...p, given}), signs).includes(-1)) p.given = given
  }
  return p
}
export const validTango = p => Object.values(TANGO_SIZES).includes(p.n) && typeof p.answer === 'string' && p.answer.length === p.n ** 2 && /^[01]+$/.test(p.answer)
  && isCells(p.given, p.n) && isPairs(p.signs, p.n) && !tangoFaults(p.n, [...p.answer].map(Number), []).size
