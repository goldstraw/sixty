// Challenge links. There's no server to keep a round on, so the link holds all of it: the
// puzzles or board, and how everyone so far did. Packed into bits to keep links short.
//   {kind: 'race', puzzles, players: [{name, level, penalty, splits}]}
//   {kind: 'words', r, len, step, board, gold, sets, players: [{name, level, score, finds: [{p, x, t}]}]}
import {validPuzzle, SIZES, TANGO_SIZES, fits, shapeOf} from './puzzles.js'
import {CELLS, SIZE} from './words.js'
import {POWERS, TWISTS, LEVELS} from './rules.js'

const VERSION = 1, KINDS = ['zip', 'patches', 'tango', 'unzip', 'sumbreak'] // the order is part of the format: only add to the end
const POWER_KINDS = ['double', 'reveal', 'freeze', 'ink', 'flip'], MAX = 5
class Writer {
  bits = []
  put(v, n) { for (let i = n - 1; i >= 0; i--) this.bits.push(Math.floor(v / 2 ** i) % 2) }
  /** Any size of whole number, small ones short: groups of five bits, each saying if there's more. */
  num(v) { v = Math.max(0, Math.round(v)); do { const low = v % 32; v = Math.floor(v / 32); this.put(v ? 1 : 0, 1); this.put(low, 5) } while (v) }
  text(s) { const b = new TextEncoder().encode(s); this.num(b.length); for (const x of b) this.put(x, 8) }
  get bytes() { return Uint8Array.from({length: Math.ceil(this.bits.length / 8)}, (_, i) => this.bits.slice(i * 8, i * 8 + 8).concat(Array(8).fill(0)).slice(0, 8).reduce((a, b) => a * 2 + b, 0)) }
}
class Reader {
  at = 0
  constructor(bytes) { this.bytes = bytes }
  get(n) { let v = 0; for (; n > 0; n--, this.at++) { if (this.at >> 3 >= this.bytes.length) throw new Error('cut short'); v = v * 2 + ((this.bytes[this.at >> 3] >> (7 - this.at % 8)) & 1) } return v }
  num() { let v = 0, scale = 1, more; do { if (scale > 2 ** 40) throw new Error('too big'); more = this.get(1); v += this.get(5) * scale; scale *= 32 } while (more); return v }
  text(max) { const n = this.num(); if (n > max) throw new Error('too long'); return new TextDecoder().decode(Uint8Array.from({length: n}, () => this.get(8))) }
}
const list = (w, items, f) => { w.num(items.length); items.forEach(f) }
const read = (r, max, f) => { const n = r.num(); if (n > max) throw new Error('too many'); return Array.from({length: n}, (_, i) => f(i)) }

const size = (table, n) => Object.values(table).indexOf(n)
const TILES = [0, -2, -102, -104, ...Array.from({length: 11}, (_, i) => 2 ** i)] // the usual Sumbreak squares, four bits each
const STEPS = n => [-n, 1, n, -1] // up, right, down, left
const putPair = (w, pair, n) => { const [a, b] = pair.split('-').map(Number); w.put(a, 6); w.put(b - a === n ? 1 : 0, 1) }
const getPair = (r, n) => { const a = r.get(6); return `${a}-${a + (r.get(1) ? n : 1)}` }
const PACK = {
  zip(w, p) {
    w.put(size(SIZES, p.n), 2)
    w.put(p.answer[0], 6)
    for (let i = 1; i < p.answer.length; i++) w.put(STEPS(p.n).indexOf(p.answer[i] - p.answer[i - 1]), 2)
    for (const c of p.answer) w.put(p.nums.includes(c) ? 1 : 0, 1)
    list(w, p.walls, pair => putPair(w, pair, p.n))
  },
  unzip(w, p) { PACK.zip(w, p); for (const l of p.word) w.put(l.charCodeAt(0) - 97, 5) },
  patches(w, p) {
    w.put(size(SIZES, p.n), 2)
    for (const a of p.answer.toSorted((a, b) => a[0] - b[0] || a[1] - b[1])) { // corners are found again by filling from the top left
      const [r, c, h, wide] = a, q = p.clues[fits(a, p)]
      w.put(h - 1, 2); w.put(wide - 1, 2); w.put((Math.floor(q.c / p.n) - r) * wide + q.c % p.n - c, 4); w.put(q.a ? 0 : 1, 1)
    }
  },
  tango(w, p) {
    w.put(size(TANGO_SIZES, p.n), 2)
    for (const v of p.answer) w.put(+v, 1)
    for (let c = 0; c < p.n ** 2; c++) w.put(p.given.includes(c) ? 1 : 0, 1)
    list(w, p.signs, pair => putPair(w, pair, p.n))
  },
  sumbreak(w, p) {
    w.put(p.w, 3); w.put(p.h, 3)
    for (const v of p.cells) { const i = TILES.indexOf(v); w.put(i < 0 ? 15 : i, 4); if (i < 0) w.num(v) }
  }
}
const OPEN = {
  zip(r, kind = 'zip') {
    const n = Object.values(SIZES)[r.get(2)], answer = [r.get(6)]
    while (answer.length < n * n) answer.push(answer.at(-1) + STEPS(n)[r.get(2)])
    if (new Set(answer).size !== n * n) throw new Error('bad path')
    return {kind, n, answer, nums: answer.filter(() => r.get(1)), walls: read(r, 40, () => getPair(r, n))}
  },
  unzip(r) { const p = OPEN.zip(r, 'unzip'); return {...p, word: p.nums.map(() => String.fromCharCode(97 + r.get(5))).join('')} },
  patches(r) {
    const n = Object.values(SIZES)[r.get(2)], full = new Uint8Array(n * n), answer = [], clues = []
    while (full.includes(0)) {
      const at = full.indexOf(0), y = Math.floor(at / n), x = at % n, h = r.get(2) + 1, w = r.get(2) + 1, k = r.get(4), hidden = r.get(1)
      if (y + h > n || x + w > n || k >= h * w) throw new Error('bad patch')
      for (let j = y; j < y + h; j++) full.fill(1, j * n + x, j * n + x + w)
      answer.push([y, x, h, w])
      clues.push({c: (y + Math.floor(k / w)) * n + x + k % w, a: hidden ? 0 : h * w, s: shapeOf(h, w)})
    }
    return {kind: 'patches', n, clues, answer}
  },
  tango(r) {
    const n = Object.values(TANGO_SIZES)[r.get(2)], all = Array.from({length: n * n}, (_, c) => c)
    return {kind: 'tango', n, answer: all.map(() => r.get(1)).join(''), given: all.filter(() => r.get(1)), signs: read(r, 40, () => getPair(r, n))}
  },
  sumbreak(r) {
    const w = r.get(3), h = r.get(3)
    return {kind: 'sumbreak', w, h, cells: Array.from({length: w * h}, () => TILES[r.get(4)] ?? r.num())}
  }
}

// A swiped word is its first tile, then a direction for each tile after it.
const AROUND = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => [y, x])).filter(([y, x]) => y || x)
function putFind(w, f) {
  w.put(f.p.length - 1, 4)
  w.put(f.p[0], 4)
  for (let i = 1; i < f.p.length; i++) {
    const y = Math.floor(f.p[i] / SIZE) - Math.floor(f.p[i - 1] / SIZE), x = f.p[i] % SIZE - f.p[i - 1] % SIZE
    w.put(AROUND.findIndex(([a, b]) => a === y && b === x), 3)
  }
  w.put(Math.log2(f.x), 2)
  w.num((f.t ?? 0) / 500)
}
function getFind(r) {
  const n = r.get(4) + 1, p = [r.get(4)]
  while (p.length < n) {
    const [y, x] = AROUND[r.get(3)], row = Math.floor(p.at(-1) / SIZE) + y, col = p.at(-1) % SIZE + x
    if (row < 0 || col < 0 || row >= SIZE || col >= SIZE) throw new Error('bad word')
    p.push(row * SIZE + col)
  }
  return {p, x: 2 ** r.get(2), t: r.num() * 500}
}

const check = bytes => bytes.reduce((h, b) => (h * 31 + b) % 65521, 7) // spots links cut short by a chat app
export function pack(c) {
  const w = new Writer()
  w.put(VERSION, 4)
  w.put(c.kind === 'race' ? 0 : 1, 1)
  if (c.kind === 'race') list(w, c.puzzles, p => { w.put(KINDS.indexOf(p.kind), 3); PACK[p.kind](w, p) })
  else {
    w.num(c.r); w.num(c.len / 1000); w.put(c.step, 2)
    for (const l of c.board) w.put(l.charCodeAt(0) - 97, 5)
    list(w, c.gold, g => w.put(g, 4))
    list(w, c.sets, s => { w.put(POWER_KINDS.indexOf(s.kind), 3); list(w, s.cells, x => w.put(x, 4)) })
  }
  list(w, c.players.slice(0, MAX), p => {
    w.text(p.name); w.put(p.level, 3)
    if (c.kind === 'race') { w.num(p.penalty / 1000); p.splits.forEach(s => w.num(s / 100)) }
    else { w.num(p.score); list(w, p.finds.slice(0, 300), f => putFind(w, f)) }
  })
  const bytes = w.bytes, sum = check(bytes)
  return btoa(String.fromCharCode(sum >> 8, sum & 255, ...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
/** The challenge, or null if the link is damaged or made up. */
export function unpack(text) {
  try {
    const all = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), ch => ch.charCodeAt(0)), r = new Reader(all.slice(2))
    if (check(r.bytes) !== all[0] * 256 + all[1] || r.get(4) !== VERSION) return null
    const c = {kind: r.get(1) ? 'words' : 'race'}
    if (c.kind === 'race') {
      c.puzzles = read(r, 40, () => OPEN[KINDS[r.get(3)]](r))
      if (!c.puzzles.length || !c.puzzles.every(validPuzzle)) return null
    } else {
      Object.assign(c, {r: r.num(), len: r.num() * 1000, step: r.get(2)})
      c.board = Array.from({length: CELLS}, () => String.fromCharCode(97 + r.get(5))).join('')
      c.gold = read(r, 6, () => r.get(4))
      c.sets = read(r, 3, () => ({kind: POWER_KINDS[r.get(3)], cells: read(r, 3, () => r.get(4))}))
      if (!/^[a-z]{16}$/.test(c.board) || !TWISTS[c.step] || c.len < 8000 || c.len > 120000 || !c.sets.every(s => POWERS[s.kind])) return null
    }
    c.players = read(r, MAX, () => {
      const p = {name: r.text(60).slice(0, 14) || 'Player', level: r.get(3)}
      if (!LEVELS[p.level]) throw new Error('bad level')
      if (c.kind === 'race') { p.penalty = r.num() * 1000; p.splits = c.puzzles.map(() => r.num() * 100); p.time = p.penalty + p.splits.reduce((a, b) => a + b, 0) }
      else { p.score = r.num(); p.finds = read(r, 300, () => getFind(r)) }
      return p
    })
    return c.players.length ? c : null
  } catch { return null }
}
export const challengeLink = c => `${location.origin}${location.pathname}#c=${pack(c)}`
/** Best first, and only as many as fit. */
export const ranked = c => ({...c, players: c.players.toSorted((a, b) => (c.kind === 'race' ? a.time - b.time : b.score - a.score)).slice(0, MAX)})

/** How far through a race someone was after `ms`: puzzles are assumed done in order, hint time last. */
export function ghostRun(p, ms) {
  let end = 0, k = 0
  while (k < p.splits.length && end + p.splits[k] <= ms) end += p.splits[k++]
  const over = ms >= p.time
  return {done: p.splits.map((_, i) => i < k), part: k < p.splits.length ? Math.min(0.95, (ms - end) / p.splits[k]) : 0, time: over ? p.time : null, penalty: over ? p.penalty : 0, splits: over ? p.splits : null, quit: false}
}
