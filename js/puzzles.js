// The race puzzles: making them, and the rules for playing them. No DOM.
import {scramble} from './rules.js'

export const KINDS = {
  zip: {name: 'Zip', about: 'Draw one line through every square, passing the numbers in order.'},
  patches: {name: 'Patches', about: 'Drag a rectangle over each clue, matching its shape and size. A ? can be any size.'},
  tango: {name: 'Tango', about: 'Tap for a sun, twice for a moon. Equal numbers in every row and column, never three together. = same, × different.'},
  anagram: {name: 'Anagram', about: 'Tap the letters to spell a nine-letter word.'}
}
export const SIZES = {small: 5, medium: 6, large: 7}
export const TANGO_SIZES = {small: 4, medium: 6, large: 8} // half suns, half moons, so always even
export const MAX_EACH = 5
const int = (n, rng) => Math.floor(rng() * n)
const shuffled = (list, rng) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1, rng); [a[i], a[j]] = [a[j], a[i]] } return a }
export const beside = (a, b, n) => (Math.abs(a - b) === n) || (Math.abs(a - b) === 1 && Math.floor(a / n) === Math.floor(b / n))
const around = n => Array.from({length: n * n}, (_, c) => [c - n, c + n, c - 1, c + 1].filter(d => d >= 0 && d < n * n && beside(c, d, n)))
const wall = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`)

// ---- Zip ------------------------------------------------------------------------
/** A random path through every square: start with a snake, then repeatedly re-hook its ends. */
function fullPath(n, rng) {
  let p = Array.from({length: n * n}, (_, i) => { const r = Math.floor(i / n), c = i % n; return r * n + (r % 2 ? n - 1 - c : c) })
  const next = around(n)
  for (let i = 0; i < n * n * 25; i++) {
    if (rng() < 0.5) p.reverse()
    const options = next[p[0]].filter(c => c !== p[1]), at = p.indexOf(options[int(options.length, rng)])
    if (at > 0) p = [...p.slice(0, at).reverse(), ...p.slice(at)]
  }
  return p
}
/** Up to `limit` solutions, or null if it takes too long to be sure. */
export function solveZip({n, nums, walls}, limit = 2, budget = 40000) {
  const blocked = new Set(walls), order = new Map(nums.map((c, i) => [c, i])), total = n * n, out = []
  const next = around(n).map((list, c) => list.filter(d => !blocked.has(wall(c, d))))
  const used = new Uint8Array(total), path = [], last = nums.at(-1)
  const visit = (cell, due) => {
    if (budget-- < 0) return
    const k = order.get(cell)
    if (k !== undefined) { if (k !== due) return; due++ }
    if (cell === last && path.length !== total - 1) return
    used[cell] = 1
    path.push(cell)
    if (path.length === total) out.push([...path])
    else {
      let dead = 0 // a square with no way in, or two with only one way, can't be finished
      for (const d of next[cell]) if (!used[d]) {
        let ways = 0
        for (const e of next[d]) if (!used[e]) ways++
        if (ways === 0 && path.length !== total - 1) dead = 9
        else if (ways === 1 && d !== last) dead++
      }
      if (dead < 2) for (const d of next[cell]) if (!used[d] && out.length < limit) visit(d, due)
    }
    path.pop()
    used[cell] = 0
  }
  visit(nums[0], 0)
  return budget < 0 && out.length < limit ? null : out
}
export function makeZip(size, rng = Math.random) {
  const n = SIZES[size]
  let best = null
  for (let attempt = 0; attempt < 12; attempt++) {
    const answer = fullPath(n, rng), stops = new Set([0, n * n - 1]), walls = new Set()
    while (stops.size < n) stops.add(1 + int(n * n - 2, rng))
    const puzzle = () => ({kind: 'zip', n, nums: [...stops].sort((a, b) => a - b).map(i => answer[i]), walls: [...walls], answer})
    const maxStops = n + (size === 'large' ? 7 : 4), maxWalls = size === 'small' ? 2 : n
    for (;;) {
      const p = puzzle(), found = solveZip(p)
      if (found?.length === 1) return {...p, unique: true}
      if (!best || p.nums.length < best.nums.length) best = p
      // Rule out the wrong answer where it first strays, with either a wall or a number.
      const other = found?.find(s => s.some((c, i) => c !== answer[i])), at = other ? other.findIndex((c, i) => c !== answer[i]) : 0
      const open = [...answer.keys()].filter(i => !stops.has(i) && (!other || other[i] !== answer[i]))
      if (other && walls.size < maxWalls && rng() < 0.55) walls.add(wall(other[at - 1], other[at]))
      else if (stops.size < maxStops && open.length) stops.add(other ? open[0] : open[int(open.length, rng)])
      else if (other && walls.size < maxWalls) walls.add(wall(other[at - 1], other[at]))
      else break
    }
  }
  return {...best, unique: false}
}
/** The line being drawn. Every move is legal by construction, so solved just means full. */
export class ZipLine {
  constructor(p) {
    this.p = p
    this.walls = new Set(p.walls)
    this.order = new Map(p.nums.map((c, i) => [c, i]))
    this.path = [p.nums[0]]
  }
  get end() { return this.path.at(-1) }
  get due() { return this.path.reduce((k, c) => k + (this.order.has(c) ? 1 : 0), 0) }
  get solved() { return this.path.length === this.p.n ** 2 }
  can(cell) {
    if (!beside(this.end, cell, this.p.n) || this.walls.has(wall(this.end, cell)) || this.path.includes(cell)) return false
    const k = this.order.get(cell)
    if (k === undefined) return true
    return k === this.due && (k < this.p.nums.length - 1 || this.path.length === this.p.n ** 2 - 1)
  }
  cut(cell) {
    const i = this.path.indexOf(cell)
    if (i < 0 || i === this.path.length - 1) return false
    this.path.length = i + 1
    return true
  }
  /** Follow the finger to a square: step, retrace, run along a line, or round one corner. */
  go(cell, lean = 0) {
    if (cell === this.end) return false
    const back = this.path.indexOf(cell)
    if (back >= 0) return back >= this.path.length - 4 && this.cut(cell)
    const n = this.p.n, [r, c] = [Math.floor(this.end / n), this.end % n], [y, x] = [Math.floor(cell / n), cell % n]
    let route
    if (r === y || c === x) {
      const step = r === y ? Math.sign(x - c) : Math.sign(y - r) * n
      route = []
      for (let k = this.end + step; ; k += step) { route.push(k); if (k === cell) break }
    } else if (Math.abs(r - y) === 1 && Math.abs(c - x) === 1) {
      const across = [r * n + x, cell], down = [y * n + c, cell], options = lean >= 0 ? [across, down] : [down, across]
      route = options.find(([k]) => this.can(k) && !this.walls.has(wall(k, cell)))
    }
    let moved = false
    for (const k of route ?? []) { if (!this.can(k)) break; this.path.push(k); moved = true }
    return moved
  }
  hint() {
    const a = this.p.answer
    let i = 0
    while (i < this.path.length && this.path[i] === a[i]) i++
    this.path = a.slice(0, Math.min(a.length, i + Math.ceil(this.p.n * 0.7)))
  }
}

// ---- Patches --------------------------------------------------------------------
// A patch is [row, column, height, width]. A clue is {c: cell, a: area or 0 if hidden, s: shape}.
export const shapeOf = (h, w) => (h === w ? 'square' : h > w ? 'tall' : 'wide')
export const inside = ([r, c, h, w], cell, n) => { const y = Math.floor(cell / n), x = cell % n; return y >= r && y < r + h && x >= c && x < c + w }
export const overlap = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]
/** The clue this patch satisfies, or -1. */
export function fits(patch, {n, clues}) {
  const held = clues.flatMap((q, i) => (inside(patch, q.c, n) ? [i] : []))
  if (held.length !== 1) return -1
  const q = clues[held[0]], [, , h, w] = patch
  return q.s === shapeOf(h, w) && (!q.a || q.a === h * w) ? held[0] : -1
}
/** The patch meant by a drag between two [row, column] cells. Another clue or a placed patch
    (`placed`: clue index -> patch) blocks the way, so a drag that goes too far stops against it.
    Drawing over a patch still replaces it if the drag started on it, or if only that fits. */
export function reach(from, to, p, placed = new Map()) {
  const {n, clues} = p, start = from[0] * n + from[1]
  const span = (h, w) => [to[0] < from[0] ? from[0] - h + 1 : from[0], to[1] < from[1] ? from[1] - w + 1 : from[1], h, w]
  const H = Math.abs(to[0] - from[0]) + 1, W = Math.abs(to[1] - from[1]) + 1, whole = span(H, W)
  const clear = patch => clues.filter(q => inside(patch, q.c, n)).length < 2 &&
    [...placed.values()].every(old => !overlap(old, patch) || inside(old, start, n))
  if (clear(whole)) return whole
  const open = []
  for (let h = 1; h <= H; h++) for (let w = 1; w <= W; w++) if (clear(span(h, w))) open.push([h, w])
  const best = open.filter(([h, w]) => !open.some(([y, x]) => y >= h && x >= w && y * x > h * w)) // as far as each can go
    .sort((a, b) => b[0] * b[1] - a[0] * a[1]).map(([h, w]) => span(h, w))
  return best.find(b => fits(b, p) >= 0) ?? (fits(whole, p) >= 0 ? whole : best[0] ?? whole)
}
export function solvePatches(p, limit = 2) {
  const {n, clues} = p, grid = new Uint8Array(n * n), used = clues.map(() => false), chosen = [], out = []
  const fill = () => {
    if (out.length >= limit) return
    const at = grid.indexOf(0)
    if (at < 0) { if (used.every(Boolean)) out.push([...chosen]); return }
    const r = Math.floor(at / n), c = at % n
    for (let w = 1; c + w <= n && !grid[at + w - 1]; w++) for (let h = 1; r + h <= n; h++) {
      const patch = [r, c, h, w], q = fits(patch, p)
      if (q < 0 || used[q]) continue
      const mark = v => { for (let y = r; y < r + h; y++) grid.fill(v, y * n + c, y * n + c + w) }
      mark(1); used[q] = true; chosen.push(patch)
      fill()
      chosen.pop(); used[q] = false; mark(0)
    }
  }
  fill()
  return out
}
export function makePatches(size, rng = Math.random) {
  const n = SIZES[size], biggest = n + 3, hide = {small: 0, medium: 0.35, large: 0.5}[size]
  let best = null
  for (let attempt = 0; attempt < 400; attempt++) {
    const grid = new Uint8Array(n * n), answer = []
    let stuck = false
    while (!stuck && grid.includes(0)) {
      const at = grid.indexOf(0), r = Math.floor(at / n), c = at % n, options = []
      for (let w = 1; c + w <= n && !grid[at + w - 1]; w++) for (let h = 1; r + h <= n; h++)
        if (h * w >= 2 && h * w <= biggest && h <= 4 && w <= 4) options.push([r, c, h, w])
      if (!options.length) { stuck = true; break }
      // Pairs are dull, so prefer bigger pieces.
      const big = options.filter(o => o[2] * o[3] > 2), pool = big.length && rng() < 0.85 ? big : options, o = pool[int(pool.length, rng)]
      for (let y = r; y < r + o[2]; y++) grid.fill(1, y * n + c, y * n + c + o[3])
      answer.push(o)
    }
    if (stuck) continue
    const clues = answer.map(([r, c, h, w]) => ({c: (r + int(h, rng)) * n + c + int(w, rng), a: h * w, s: shapeOf(h, w)}))
    const p = {kind: 'patches', n, clues, answer}
    if (solvePatches(p).length !== 1) { best ??= p; continue }
    for (const q of shuffled(clues, rng)) {
      if (rng() > hide) continue
      const a = q.a
      q.a = 0
      if (solvePatches(p).length !== 1) q.a = a
    }
    return {...p, unique: true}
  }
  return {...best, unique: false}
}

// ---- Tango ----------------------------------------------------------------------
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

// ---- races ----------------------------------------------------------------------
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
/** Puzzles arrive from another phone, so check every field before drawing anything. */
export function validPuzzle(p) {
  const cells = (v, n) => Array.isArray(v) && v.length > 1 && v.length <= n * n && v.every(c => Number.isInteger(c) && c >= 0 && c < n * n)
  if (p?.kind === 'anagram') return /^[a-z]{9}$/.test(p.letters) && /^[a-z]{9}$/.test(p.answer)
  const pairs = (v, n) => Array.isArray(v) && v.length <= n * n * 2 && v.every(w => {
    const m = /^(\d+)-(\d+)$/.exec(w)
    return m && +m[2] < n ** 2 && beside(+m[1], +m[2], n)
  })
  if (p?.kind === 'tango') return Object.values(TANGO_SIZES).includes(p.n) && typeof p.answer === 'string' && p.answer.length === p.n ** 2 && /^[01]+$/.test(p.answer)
    && cells(p.given, p.n) && pairs(p.signs, p.n) && !tangoFaults(p.n, [...p.answer].map(Number), []).size
  if (!Object.values(SIZES).includes(p?.n)) return false
  if (p.kind === 'zip') return cells(p.nums, p.n) && cells(p.answer, p.n) && pairs(p.walls, p.n)
  return p.kind === 'patches' && Array.isArray(p.clues) && p.clues.length > 1 && cells(p.clues.map(q => q?.c), p.n)
    && p.clues.every(q => ['square', 'tall', 'wide'].includes(q.s) && Number.isInteger(q.a) && q.a >= 0 && q.a <= 16)
    && Array.isArray(p.answer) && p.answer.every(a => Array.isArray(a) && a.length === 4 && a.every(v => Number.isInteger(v) && v >= 0 && v <= p.n))
}
