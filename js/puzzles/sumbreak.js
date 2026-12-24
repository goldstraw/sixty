// Sumbreak: merge equal neighbours until one tile is left. A square holds 0 for empty, a number,
// -2 for +2, or -102 and -104 for ×2 and ×4, which work on any number, once.
import {shuffled, int} from './grid.js'

const SHAPES = {small: ['3x3'], medium: ['3x4', '4x4'], large: ['4x5']}, SPECIAL = {a2: -2, x2: -102, x4: -104}
const MOST = 9999
export const label = v => (v > 0 ? String(v) : v === -2 ? '+2' : `×${-v - 100}`)
/** What two squares make together, or 0 if they don't merge. */
export function merged(a, b) {
  if (!a || !b || (a < 0 && b < 0)) return 0
  if (a > 0 && b > 0) return a === b ? a + b : 0
  const v = Math.max(a, b), by = Math.min(a, b)
  return by > -100 ? v - by : v * (-by - 100)
}
export const nextTo = (c, w, h) => [c - w, c % w < w - 1 ? c + 1 : -1, c + w, c % w ? c - 1 : -1].filter(d => d >= 0 && d < w * h)
/** Merges that finish the board, as [from, onto], or null if there are none. Undefined means it gave up. */
export function solveSumbreak({w, h, cells: start}, budget = 200000) {
  const near = Array.from(start, (_, c) => nextTo(c, w, h)), bits = near.map(list => list.reduce((m, d) => m | 1 << d, 0))
  const cells = [...start], dead = new Set(), out = []
  let live = cells.reduce((m, v, c) => (v ? m | 1 << c : m), 0)
  const whole = m => { // nothing moves into an empty square, so a board in two pieces is lost
    let seen = m & -m, edge = seen
    while (edge) {
      let next = 0
      while (edge) { const c = 31 - Math.clz32(edge); edge ^= 1 << c; next |= bits[c] }
      edge = next & m & ~seen
      seen |= edge
    }
    return seen === m
  }
  // Numbers only grow, so the smallest ones must already be beside their match or a special.
  const lonely = () => {
    let least = Infinity
    for (const v of cells) if (v > 0 && v < least) least = v
    return cells.some((v, c) => v === least && !near[c].some(d => cells[d] === least || cells[d] < 0))
  }
  const visit = left => {
    if (left === 1) return true
    if (lonely()) return false
    const key = String.fromCharCode(...cells.map(v => v + 200))
    if (dead.has(key) || budget-- < 0) return false
    const tries = []
    for (let c = 0; c < cells.length; c++) if (cells[c] && whole(live ^ 1 << c)) for (const d of near[c]) {
      const v = merged(cells[c], cells[d])
      if (v) tries.push([v, c, d])
    }
    tries.sort((a, b) => a[0] - b[0]) // small ones first, as they have the fewest ways out
    for (const [v, c, d] of tries) {
      const a = cells[c], b = cells[d]
      cells[c] = 0; cells[d] = v; live ^= 1 << c
      const ok = visit(left - 1)
      cells[c] = a; cells[d] = b; live ^= 1 << c
      if (ok) { out.push([c, d]); return true }
    }
    dead.add(key)
    return false
  }
  return visit(cells.filter(Boolean).length) ? out.reverse() : budget < 0 ? undefined : null
}
/** Boards are made ahead of time by tools/build-sumbreak.mjs, as good ones are slow to find. */
export function readBoard(line) {
  const [size, ...cells] = line.split('-'), [w, h] = size.split('x').map(Number)
  return {kind: 'sumbreak', w, h, cells: cells.map(v => SPECIAL[v] ?? +v)}
}
/** One from the bank, turned or mirrored at random so it's seldom the same twice. `line` says which. */
export function makeSumbreak(size, bank, rng = Math.random) {
  const shape = shuffled(SHAPES[size], rng)[0], list = bank.filter(line => line.startsWith(shape)), line = list[int(list.length, rng)]
  let {kind, w, h, cells} = readBoard(line)
  if (rng() < 0.5) cells = cells.map((_, c) => cells[c - c % w + w - 1 - c % w])
  if (rng() < 0.5) cells = cells.map((_, c) => cells[(h - 1 - Math.floor(c / w)) * w + c % w])
  if (w === h && rng() < 0.5) cells = cells.map((_, c) => cells[(c % w) * w + Math.floor(c / w)])
  return {kind, w, h, cells, line}
}
/** A board being played. */
export class Sumbreak {
  constructor(p) {
    Object.assign(this, {p, w: p.w, h: p.h, past: []})
    this.cells = [...p.cells]
    this.total = p.cells.filter(Boolean).length - 1
  }
  get solved() { return this.past.length === this.total }
  get stuck() { return !this.solved && !this.cells.some((_, c) => nextTo(c, this.w, this.h).some(d => this.can(c, d))) }
  can(from, onto) { return nextTo(from, this.w, this.h).includes(onto) && merged(this.cells[from], this.cells[onto]) > 0 }
  go(from, onto) {
    if (!this.can(from, onto)) return false
    this.past.push([from, onto, this.cells[from], this.cells[onto]])
    this.cells[onto] = merged(this.cells[from], this.cells[onto])
    this.cells[from] = 0
    return true
  }
  /** Takes back the last merge and says which it was. */
  undo() {
    const last = this.past.pop()
    if (last) [this.cells[last[0]], this.cells[last[1]]] = last.slice(2)
    return last
  }
  /** Takes back everything since the last merge onto this square, and that merge too. Says which they were, newest first. */
  rewind(c) {
    const i = this.past.findLastIndex(m => m[1] === c), out = []
    while (i >= 0 && this.past.length > i) out.push(this.undo())
    return out
  }
  /** Back to where it could still be won, then one merge on. */
  hint() {
    let way
    while (!(way = solveSumbreak(this)) && this.past.length) this.undo()
    if (way) this.go(...way[0])
    return way?.[0]
  }
}
export const validSumbreak = p => Object.values(SHAPES).flat().includes(`${p.w}x${p.h}`) && Array.isArray(p.cells) && p.cells.length === p.w * p.h
  && p.cells.every(v => Number.isInteger(v) && v <= MOST && (v >= 0 || Object.values(SPECIAL).includes(v))) && p.cells.filter(Boolean).length > 1 && !!solveSumbreak(p)
