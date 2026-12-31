// Makes the Tangos for races, in the style of LinkedIn's. Theirs look designed: one shape of given
// squares and one shape of signs, repeated by symmetry, and no sign ever touches a given square.
// They also stick to steps people can see, so a board that needs anything deeper is thrown out.
import {int, wall} from './grid.js'
import {TANGO_SIZES, linesOf, fillings, tangoSigns, tangoStart} from './tango.js'
import {proofs, ORDER} from '../coach.js'

// Each symmetry as the maps that build it from (row, column), with m the last row or column.
const HALF = (r, c, m) => [m - r, m - c], ACROSS = (r, c, m) => [r, m - c], DOWN = (r, c, m) => [m - r, c]
const SLANT = (r, c) => [c, r], RISE = (r, c, m) => [m - c, m - r], QUARTER = (r, c, m) => [c, m - r]
const SYMMETRIES = [[5, [HALF]], [1.5, [ACROSS]], [0.5, [DOWN]], [1, [SLANT]], [1, [RISE]], [1.5, [ACROSS, DOWN]], [1, [SLANT, RISE]], [1.5, [QUARTER]]]
// Shapes as steps from a first square. Given squares either sit together or keep apart, never both.
const GIVENS = [[5, [[0, 0]]], [2, [[0, 0], [1, 1]]], [1, [[0, 0], [1, 1], [2, 2]]], [3, [[0, 0], [0, 1]]], [1.5, [[0, 0], [0, 1], [0, 2]]], [1, [[0, 0], [0, 1], [1, 0]]]]
// Signs are drawn along a path of squares: one alone, a straight run, a corner, a staircase.
const SIGNS = [[3, [[0, 0], [0, 1]]], [2, [[0, 0], [0, 1], [0, 2]]], [1, [[0, 0], [0, 1], [0, 2], [0, 3]]], [3, [[1, 0], [0, 0], [0, 1]]], [2, [[0, 0], [0, 1], [1, 1], [1, 2]]], [1.5, [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]]], [1, [[1, 0], [0, 0], [0, 1], [0, 2]]]]
// [fewest, most] given squares, signs, and both. mix: how often the hardest step is of each kind.
const STYLE = {
  small: {given: [2, 4], signs: [2, 4], both: [4, 7], mix: {basic: 3, blank: 7}},
  medium: {given: [2, 10], signs: [4, 12], both: [10, 18], mix: {basic: 1, blank: 3, last: 3, far: 3}},
  large: {given: [4, 18], signs: [8, 22], both: [22, 34], mix: {blank: 3, last: 7}}
}
const KIND = Object.fromEntries(ORDER.map((s, i) => [s, i < 4 ? 'basic' : s === 'last' ? 'last' : 'blank']))
const HARDEST = ['basic', 'blank', 'last', 'far']
const draw = (list, rng) => { let at = rng() * list.reduce((t, [w]) => t + w, 0); return (list.find(([w]) => (at -= w) < 0) ?? list.at(-1))[1] }

/** The two "what if" steps LinkedIn uses, both on a row or column of six:
    a blank = pair at one end is the opposite of the far end, as three in a row would follow;
    with a blank = pair and a blank × pair, the other two squares match, and the = pair is their opposite. */
export function farSteps(n, grid, signs) {
  const out = new Map()
  if (n !== 6) return out
  for (const line of linesOf(n)) {
    const v = line.map(c => grid[c]), at = signs.flatMap(([a, b, same]) => { const i = line.indexOf(a), j = line.indexOf(b); return i < 0 || j < 0 || v[i] >= 0 || v[j] >= 0 ? [] : [[i, j, same]] })
    for (const [i, j, same] of at) if (same) {
      const far = i === 0 ? v[5] : j === 5 ? v[0] : -1
      if (far >= 0) for (const k of [i, j]) out.set(line[k], 1 - far)
      for (const [x, y, equal] of at) if (!equal && x !== i && x !== j && y !== i && y !== j) {
        const rest = [0, 1, 2, 3, 4, 5].filter(k => ![i, j, x, y].includes(k)), s = v[rest[0]] >= 0 ? v[rest[0]] : v[rest[1]]
        if (s >= 0) { for (const k of rest) if (v[k] < 0) out.set(line[k], s); for (const k of [i, j]) out.set(line[k], 1 - s) }
      }
    }
  }
  return out
}
/** The hardest kind of step the board needs, taking the easiest on offer each time, or null if it
    needs one nobody should have to find. */
export function tangoNeeds(n, start, signs) {
  const grid = [...start]
  let top = 0
  while (grid.includes(-1)) {
    const found = [...proofs(n, grid, signs).values()], easy = found.filter(s => KIND[s.skill] === 'basic')
    if (easy.length) { for (const s of easy) grid[s.c] = s.v; continue }
    const next = found.filter(s => s.skill !== 'whatif').sort((a, b) => ORDER.indexOf(a.skill) - ORDER.indexOf(b.skill))[0]
    if (next) { top = Math.max(top, HARDEST.indexOf(KIND[next.skill])); grid[next.c] = next.v; continue }
    const far = farSteps(n, grid, signs)
    if (!far.size) return null
    top = 3
    for (const [c, s] of far) grid[c] = s
  }
  return HARDEST[top]
}
function answerFor(n, rng) {
  const all = fillings(n)
  for (;;) {
    const rows = []
    while (rows.length < n) {
      const fits = all.filter(v => v.every((s, c) => rows.reduce((t, r) => t + (r[c] === s), 1) <= n / 2 && !(rows.length > 1 && rows.at(-1)[c] === s && rows.at(-2)[c] === s)))
      if (!fits.length) break
      rows.push(fits[int(fits.length, rng)])
    }
    if (rows.length === n) return rows.flat()
  }
}
/** Given squares and signs, by place only, or null if this try doesn't come out well. */
function layout(n, {given: [g0, g1], signs: [s0, s1], both: [b0, b1]}, rng) {
  const m = n - 1, maps = draw(n === 8 ? SYMMETRIES.map(([w, f]) => [f.length > 1 || f[0] === QUARTER ? w * 4 : w, f]) : SYMMETRIES, rng), within = (x, [lo, hi]) => x >= lo && x <= hi
  const orbit = cells => { // every copy of a shape, itself included
    const seen = new Map([[String(cells), cells]])
    for (const shape of seen.values()) for (const f of maps) {
      const copy = shape.map(c => { const [r, x] = f(Math.floor(c / n), c % n, m); return r * n + x })
      if (!seen.has(String(copy))) seen.set(String(copy), copy)
    }
    return [...seen.values()]
  }
  const put = shape => { // somewhere on the board, turned at random
    const turn = int(4, rng), flip = rng() < 0.5, r0 = int(n, rng), c0 = int(n, rng), out = []
    for (let [r, c] of shape) {
      if (flip) c = -c
      for (let k = 0; k < turn; k++) [r, c] = [c, -r]
      r += r0; c += c0
      if (r < 0 || c < 0 || r > m || c > m) return null
      out.push(r * n + c)
    }
    return out
  }
  const beside = c => [c - n, c + n, ...(c % n ? [c - 1] : []), ...(c % n < m ? [c + 1] : [])]
  const given = new Set(), signs = new Set(), held = new Set(), wantG = g0 + int(g1 - g0 + 1, rng), wantS = Math.max(s0, b0 - wantG, s0 + int(s1 - s0 + 1, rng))
  const spot = draw(GIVENS, rng), path = draw(SIGNS, rng), joined = spot.some(([r, c]) => r + c === 1)
  const most = n === 8 ? 3 : 2 // a shape set down more often than this stops looking like one
  let sets = 0
  for (let k = 0; k < 30 && given.size < wantG && sets < most; k++) {
    const at = put(spot), all = at && new Set(orbit(at).flat())
    if (!all || given.size + all.size > g1 || [...all].some(c => given.has(c) || beside(c).some(d => given.has(d) || (!joined && all.has(d))))) continue
    for (const c of all) given.add(c)
    sets++
  }
  sets = 0
  for (let k = 0; k < 60 && signs.size < wantS && sets < most; k++) {
    const at = put(path), copies = at && orbit(at)
    if (!copies || copies.flat().some(c => given.has(c) || held.has(c))) continue
    const all = new Set(copies.flatMap(p => p.slice(1).map((c, i) => wall(p[i], c))))
    if (signs.size + all.size > s1 || (path.length === 2 && new Set([...all].flatMap(s => s.split('-'))).size < all.size * 2)) continue
    for (const s of all) signs.add(s)
    for (const c of copies.flat()) held.add(c)
    sets++
  }
  return within(given.size, [g0, g1]) && within(signs.size, [s0, s1]) && within(given.size + signs.size, [b0, b1]) ? {given: [...given].sort((a, b) => a - b), signs: [...signs]} : null
}
/** A themed board. The hardest step it needs is picked first, so hard ones aren't crowded out. */
export function makeThemedTango(size, rng = Math.random) {
  const n = TANGO_SIZES[size], style = STYLE[size], want = draw(Object.entries(style.mix).map(([k, w]) => [w, k]), rng)
  let spare = null
  for (let k = 0; ; k++) {
    if (spare && k > 1500) return spare // close enough: fair and themed, just easier or harder than hoped
    const place = layout(n, style, rng)
    if (!place) continue
    // A good layout is worth a few different answers.
    for (let i = 0; i < 4; i++) {
      const p = {kind: 'tango', n, given: place.given, signs: place.signs, answer: answerFor(n, rng).join('')}, need = tangoNeeds(n, tangoStart(p), tangoSigns(p))
      if (need === want) return p
      if (need) spare = p
    }
  }
}
