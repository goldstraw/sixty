// Zip: one line through every square, passing the numbers in order.
import {SIZES, int, beside, around, wall, isCells, isPairs} from './grid.js'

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
  return {kind: 'zip', ...drawZip({n, stops: n, maxStops: n + (size === 'large' ? 7 : 4), maxWalls: size === 'small' ? 2 : n, tries: 12}, rng)}
}
/** A Zip that starts with `stops` numbers and gains more, or walls, until it has one answer. */
export function drawZip({n, stops: first, maxStops, maxWalls, tries}, rng) {
  let best = null
  for (let attempt = 0; attempt < tries; attempt++) {
    const answer = fullPath(n, rng), stops = new Set([0, n * n - 1]), walls = new Set()
    while (stops.size < first) stops.add(1 + int(n * n - 2, rng))
    const puzzle = () => ({n, nums: [...stops].sort((a, b) => a - b).map(i => answer[i]), walls: [...walls], answer})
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
  get next() { return this.due }
  free(cell) { return beside(this.end, cell, this.p.n) && !this.walls.has(wall(this.end, cell)) && !this.path.includes(cell) }
  can(cell) {
    if (!this.free(cell)) return false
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
    if (cell === this.end || !this.path.length) return false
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
export const validZip = p => Object.values(SIZES).includes(p.n) && isCells(p.nums, p.n) && isCells(p.answer, p.n) && isPairs(p.walls, p.n)
