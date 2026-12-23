// Patches: cover the board with rectangles, one to a clue.
import {SIZES, int, shuffled, isCells} from './grid.js'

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
export const validPatches = p => Object.values(SIZES).includes(p.n) && Array.isArray(p.clues) && p.clues.length > 1 && isCells(p.clues.map(q => q?.c), p.n)
  && p.clues.every(q => ['square', 'tall', 'wide'].includes(q.s) && Number.isInteger(q.a) && q.a >= 0 && q.a <= 16)
  && Array.isArray(p.answer) && p.answer.every(a => Array.isArray(a) && a.length === 4 && a.every(v => Number.isInteger(v) && v >= 0 && v <= p.n))
