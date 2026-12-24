// Makes the Sumbreak boards in data/sumbreak.txt. Good ones are slow to find, large ones most of
// all, so they're made here rather than on a phone. Prints one board to a line:
//   node tools/build-sumbreak.mjs 3x3|3x4|4x4|4x5 COUNT [SEED]
//
// Boards follow LinkedIn's first 37 Sumbreaks: one solution, or two at most, if you ignore the
// order and direction of merges; never a special tile as the last merge, as its value wouldn't
// matter; only x2, x4 and +2, and never adders with multipliers.
import {solveSumbreak, readBoard} from '../js/puzzles/sumbreak.js'

const isNum = c => c > 0
// Value made by merging a and b, or 0 if they don't merge.
function combine(a, b) {
  if (a > 0 && b > 0) return a === b ? a + b : 0
  if (a < 0 && b < 0 || !a || !b) return 0
  const n = a > 0 ? a : b, k = a > 0 ? b : a
  return k > -100 ? n - k : n * (-k - 100)
}

const nbCache = {}
function neighbours(w, h) {
  return nbCache[w + 'x' + h] ||= Array.from({ length: w * h }, (_, i) => {
    const x = i % w, y = i / w | 0, r = []
    if (y) r.push(i - w)
    if (x < w - 1) r.push(i + 1)
    if (y < h - 1) r.push(i + w)
    if (x) r.push(i - 1)
    return r
  })
}

function moves(b) {
  const nb = neighbours(b.w, b.h), out = []
  for (let i = 0; i < b.cells.length; i++)
    if (b.cells[i]) for (const j of nb[i])
      if (combine(b.cells[i], b.cells[j])) out.push([i, j])
  return out
}

function apply(b, i, j) {
  const cells = b.cells.slice()
  cells[j] = combine(cells[i], cells[j])
  cells[i] = 0
  return { w: b.w, h: b.h, cells }
}

const count = cells => cells.reduce((n, c) => n + (c !== 0), 0)
const solved = b => count(b.cells) === 1

// Nothing ever moves into an empty cell, so a split board can't be won.
function connected(cells, nb) {
  const start = cells.findIndex(c => c)
  const seen = new Uint8Array(cells.length), stack = [start]
  let n = 1; seen[start] = 1
  while (stack.length) for (const j of nb[stack.pop()])
    if (cells[j] && !seen[j]) { seen[j] = 1; n++; stack.push(j); }
  return n === count(cells)
}

// Seeded random numbers, so a run can be repeated.
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

// ---------- counting solutions ----------
// Two solutions are the same if they join the same groups of starting tiles, whatever the order
// or direction of the merges. Each group gets a random-looking number, and a solution is the
// sum of its groups' numbers, so comparing sums compares solutions.
const mix = x => { x = Math.imul(x ^ x >>> 16, 0x45d9f3b); x = Math.imul(x ^ x >>> 15, 0x2c1b3c6d); return (x ^ x >>> 16) >>> 0; }
const wide = (a, b) => mix(a) * 1048576 + (mix(b) & 1048575)          // 52 bits
const MOD = 2 ** 52, add = (a, b) => { const c = a + b; return c >= MOD ? c - MOD : c; }
const sub = (a, b) => a >= b ? a - b : a - b + MOD
const groupId = m => wide(m ^ 0x5bd1e995, m + 0x3c6ef372 | 0)
const cellId = (v, i) => wide(Math.imul(v + 2000, 64) + i, Math.imul(v + 2000, 8191) ^ i << 20)
const tileId = (m, i) => wide(Math.imul(m, 33) + i ^ 0x1b873593, Math.imul(m ^ i << 26, 0x9e3779b1))

const maskCache = {}
const adjacency = (w, h) => maskCache[w + 'x' + h] ||= neighbours(w, h).map(a => a.reduce((m, j) => m | 1 << j, 0))

// Is this set of cells (as bits) in one piece?
function wholeTest(w, h) {
  const adj = adjacency(w, h)
  return m => {
    let seen = m & -m, edge = seen
    while (edge) {
      let next = 0
      while (edge) { const i = 31 - Math.clz32(edge); edge ^= 1 << i; next |= adj[i]; }
      edge = next & m & ~seen; seen |= edge
    }
    return seen === m
  }
}

// How many different solutions, stopping as soon as there are more than `cap`. Returns
// Infinity past the cap, and also if any solution ends on a special tile: nothing has to match
// the last total, so that tile's value would not matter.
function countSolutions(b, cap = 2, limit = 150000) {
  const nb = neighbours(b.w, b.h), cells = b.cells.slice(), N = cells.length
  const group = cells.map((c, i) => c ? 1 << i : 0), dead = new Set(), memo = new Map(), NONE = [], DONE = [0]
  let stop = false, live = group.reduce((a, m) => a | m, 0)
  const whole = wholeTest(b.w, b.h)
  // Numbers only grow, so the smallest ones must already be beside their match or a special.
  const lonely = () => {
    let least = Infinity
    for (const v of cells) if (v > 0 && v < least) least = v
    return cells.some((v, i) => v === least && !nb[i].some(j => cells[j] === least || cells[j] < 0))
  }
  const rec = (n, hv, hm) => {
    if (n === 1) return DONE
    if (lonely()) return NONE
    if (dead.has(hv)) return NONE
    const key = add(hv, hm), hit = memo.get(key)
    if (hit) return hit
    if (dead.size + memo.size > limit) { stop = true; return NONE; }
    const out = []
    for (let i = 0; i < N; i++) {
      const a = cells[i]
      if (!a) continue
      if (!whole(live & ~(1 << i))) continue        // a split board can't be won
      for (const j of nb[i]) {
        const c = cells[j], v = combine(a, c)
        if (!v) continue
        const gi = group[i], gj = group[j], g = gi | gj
        cells[i] = 0; cells[j] = v; group[i] = 0; group[j] = g; live &= ~(1 << i)
        const r = rec(n - 1, add(sub(sub(hv, cellId(a, i)), cellId(c, j)), cellId(v, j)),
          add(sub(sub(hm, tileId(gi, i)), tileId(gj, j)), tileId(g, j)))
        cells[i] = a; cells[j] = c; group[i] = gi; group[j] = gj; live |= 1 << i
        if (stop) return NONE
        if (!r.length) continue
        if (n === 2 && (a < 0 || c < 0)) { stop = true; return NONE; }
        const id = groupId(g)
        for (const s of r) { const t = add(s, id); if (!out.includes(t)) out.push(t); }
        if (out.length > cap) { stop = true; return NONE; }
      }
    }
    if (out.length) memo.set(key, out); else dead.add(hv)
    return out
  }
  let hv = 0, hm = 0
  cells.forEach((c, i) => { if (c) { hv = add(hv, cellId(c, i)); hm = add(hm, tileId(group[i], i)); } })
  const r = rec(count(cells), hv, hm)
  return stop ? Infinity : r.length
}

// ---------- building ----------
// Un-merge one final tile until the board holds `tiles` tiles, so it can always be solved.
// Every solution of a board carries over to the board before it, so un-merging never loses
// solutions. That lets us check the count as we go and turn back at once when it grows.
// `keepHalf` leaves one half of the final number whole, so it is on the board from the start.
function build({ w, h, tiles, final, wilds, cap, keepHalf }, rand) {
  const nb = neighbours(w, h), left = wilds.slice()
  let kept = -1
  let cells = new Array(w * h).fill(0)
  cells[rand() * cells.length | 0] = final
  for (let n = 1; n < tiles; n++) {
    const opt = [], room = tiles - n
    cells.forEach((v, t) => {
      if (v <= 0 || t === kept) return
      for (const s of nb[t]) {
        if (cells[s]) continue
        const free = nb[s].filter(k => !cells[k]).length, weight = free === 0 ? 4 : free === 1 ? 2 : 1
        if (v % 2 === 0 && room > left.length) opt.push([t, s, v / 2, v / 2, 0, weight])
        if (n > 1) for (const k of new Set(left)) {
          const m = -k - 100, u = k > -100 ? v + k : v % m ? 0 : v / m
          if (u > 0) opt.push(rand() < .5 ? [t, s, u, k, k, weight] : [t, s, k, u, k, weight])
        }
      }
    })
    let ok = false
    for (let tries = 0; tries < 12 && opt.length && !ok; tries++) {
      let r = rand() * opt.reduce((a, o) => a + o[5], 0), at = 0
      while (at < opt.length - 1 && (r -= opt[at][5]) > 0) at++
      const [t, s, x, y, k] = opt.splice(at, 1)[0], next = cells.slice()
      next[t] = x; next[s] = y
      if (n > 3 && countSolutions({ w, h, cells: next }, cap) > cap) continue
      cells = next; ok = true
      if (n === 1 && keepHalf) kept = rand() < .5 ? t : s
      if (k) left.splice(left.indexOf(k), 1)
    }
    if (!ok) return null
  }
  return left.length ? null : { w, h, cells }
}

// Solve a board completely. The difficulty number is about traps: imagine a player who picks
// merges at random but never splits the board. `odds` is their exact chance of winning, and
// `bits` is -log2(odds), so each extra bit makes the board twice as unforgiving.
function analyse(b, cap = 400000) {
  const nb = neighbours(b.w, b.h), cells = b.cells.slice(), N = cells.length, memo = new Map()
  const whole = wholeTest(b.w, b.h)
  let full = false, live = cells.reduce((m, c, i) => c ? m | 1 << i : m, 0)
  const rec = (n, hv) => {
    if (n === 1) return 1
    const hit = memo.get(hv)
    if (hit !== undefined) return hit
    if (memo.size >= cap) { full = true; return 0; }
    let sum = 0, tried = 0
    for (let i = 0; i < N; i++) {
      const a = cells[i]
      if (!a || !whole(live & ~(1 << i))) continue
      for (const j of nb[i]) {
        const c = cells[j], v = combine(a, c)
        if (!v) continue
        cells[i] = 0; cells[j] = v; live &= ~(1 << i)
        tried++
        sum += rec(n - 1, add(sub(sub(hv, cellId(a, i)), cellId(c, j)), cellId(v, j)))
        cells[i] = a; cells[j] = c; live |= 1 << i
      }
    }
    const odds = tried ? sum / tried : 0
    memo.set(hv, odds)
    return odds
  }
  const odds = rec(count(cells), cells.reduce((h, c, i) => c ? add(h, cellId(c, i)) : h, 0))
  return full ? null : { odds, bits: -Math.log2(odds), states: memo.size }
}

const X2 = -102, X4 = -104, A2 = -2
const SMALL = [[9, []], [3, [X2]], [2, [X4]], [.8, [X2, X2]], [.8, [X4, X4]], [1, [A2, A2]], [.3, [A2, A2, A2]]]
const MIDDLE = [[6, []], [1.5, [X2]], [1.5, [X4]], [.8, [X2, X2]], [.8, [X4, X4]], [.6, [A2, A2]]]
const LARGE = [[12, []], [2, [X2]], [2, [X4]], [2, [X2, X2]], [2, [X4, X4]], [1, [X2, X4]], [1, [A2, A2]],
  [.4, [X2, X2, X4, X4]], [.4, [A2, A2, A2, A2]]]
// least: lowest difficulty accepted, see analyse. finals: final numbers without adders. holes: [weight, count].
const SIZES = {
  '3x3': { w: 3, h: 3, sets: SMALL, finals: [16, 16, 16, 32, 32, 32, 32, 32, 64, 64, 128, 128], holes: [[7, 0], [1, 1]], least: 8 },
  '3x4': { w: 3, h: 4, sets: MIDDLE, finals: [32, 32, 64, 128], holes: [[4, 0], [1, 1]], least: 10 },
  '4x4': { w: 4, h: 4, sets: LARGE, finals: [16, 32, 32, 32, 32, 64, 64, 64, 64, 64, 64, 128, 128, 128, 128, 256, 512, 1024], holes: [[8, 0], [1, 1], [5, 2], [1, 3], [3, 4]], least: 13 },
  '4x5': { w: 4, h: 5, sets: LARGE, finals: [64, 64, 128, 128, 256], holes: [[3, 0], [1, 2], [1, 4]], least: 18 },
}
const ADDER_FINALS = [20, 24, 28, 32, 36, 40, 48, 52, 56, 64, 72, 80, 100]

function generate(size, seed) {
  const S = SIZES[size], rand = rng(seed)
  const pick = a => a[rand() * a.length | 0]
  const draw = a => { let r = rand() * a.reduce((n, x) => n + x[0], 0); return a.find(x => (r -= x[0]) < 0)[1]; }
  // The special set and the number of solutions are settled first, so that kinds which are
  // harder to build don't get crowded out. Give up on a combination only if it won't come.
  for (;;) {
    const wilds = draw(S.sets), adders = wilds.includes(A2), cap = rand() < .7 ? 1 : 2, keepHalf = rand() < .4
    for (let tries = 0; tries < 150; tries++) {
      const b = build({ w: S.w, h: S.h, tiles: S.w * S.h - draw(S.holes), wilds, cap, keepHalf, final: pick(adders ? ADDER_FINALS : S.finals) }, rand)
      if (!b || !b.cells.includes(1)) continue
      const top = Math.max(...b.cells), end = finalOf(b)
      if (end > top * (rand() < .05 ? 8 : 4)) continue
      const a = analyse(b)
      if (a && a.bits >= S.least) return b
    }
  }
}
// The final number of a board, following any one solution.
function finalOf(b) {
  const dead = new Set(), nb = neighbours(b.w, b.h)
  const rec = b => {
    if (solved(b)) return b.cells.find(c => c)
    const key = b.cells.join()
    if (dead.has(key)) return 0
    for (const [i, j] of moves(b)) { const n = apply(b, i, j); if (connected(n.cells, nb)) { const f = rec(n); if (f) return f; } }
    dead.add(key)
    return 0
  }
  return rec(b)
}

const encode = b => `${b.w}x${b.h}-` + b.cells.map(c => c >= 0 ? c : c > -100 ? 'a' + -c : 'x' + (-c - 100)).join('-')

// No two boards the same, even turned or mirrored.
function shapeKey({ w, h, cells }) {
  const at = (x, y) => cells[y * w + x], all = []
  for (const turn of [false, true]) for (const fx of [0, 1]) for (const fy of [0, 1]) {
    const W = turn ? h : w, H = turn ? w : h
    all.push([W, ...Array.from({ length: W * H }, (_, i) => {
      const [x, y] = turn ? [i / W | 0, i % W] : [i % W, i / W | 0]
      return at(fx ? w - 1 - x : x, fy ? h - 1 - y : y)
    })].join())
  }
  return all.sort()[0]
}
const [size, wanted, seed = Date.now() % 1e9] = process.argv.slice(2), seen = new Set()
for (let k = 0; seen.size < +wanted; k++) {
  const b = generate(size, +seed + k), key = shapeKey(b), line = encode(b)
  if (seen.has(key)) continue
  const start = performance.now()
  solveSumbreak(readBoard(line))
  if (performance.now() - start > 60) continue // the hint button would be slow on a phone
  seen.add(key)
  console.log(line)
}
