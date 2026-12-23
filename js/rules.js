// What makes each round different. No DOM, so all of it can be tested in Node.
import {SIZE, CELLS, points} from './words.js'
import {makeBoard, richness, BAG} from './board.js'

export const MODES = {
  versus: {name: 'Free-for-all', about: 'Most points wins. Attacks hit whoever is ahead.'},
  teams: {name: 'Teams', about: 'Scores add up. Tap a name to switch sides.'},
  together: {name: 'Together', about: 'One shared target. Everyone’s words count.'}
}
export const TWISTS = [
  {id: 'gold', name: 'Gold tile', about: 'Use the gold tile to double your word. It keeps moving.', gold: true},
  {id: 'crumble', name: 'Crumble', about: 'Letters you use vanish and new ones drop in.', crumble: true},
  {id: 'power', name: 'Power-ups', about: 'Use all three glowing tiles in one word to grab the power.', power: true},
  {id: 'finale', name: 'Finale', about: 'Gold, power-ups and double points for everything.', gold: true, power: true, times: 2}
]
export const POWERS = {
  double: {name: 'Double', verb: 'doubled up', help: true, ms: 10_000},
  reveal: {name: 'Reveal', verb: 'got a reveal', help: true, ms: 6000},
  freeze: {name: 'Freeze', verb: 'froze', ms: 3500},
  ink: {name: 'Ink', verb: 'inked', ms: 6000},
  flip: {name: 'Flip', verb: 'flipped', ms: 6000}
}
// Handicaps. Players choose their own; everyone can see them.
//   times: score multiplier      min: shortest word that counts     nudge: ms before a hint
//   hint: what a hint adds to your time in a puzzle race, or null for no hints
//   need: glowing tiles needed   harm: how long ink and flip last   ice: [letters, ms to melt]
export const LEVELS = [
  {name: 'Rookie', hint: 0, times: 6, min: 3, nudge: 5000, need: 2, harm: 0.6, ice: [4, 7000], about: '×6 points. Three-letter words count. Fast hints, easy power-ups.'},
  {name: 'Casual', hint: 5000, times: 3, min: 3, nudge: 8000, need: 3, harm: 0.8, ice: [4, 9000], about: '×3 points. Three-letter words count. Hints when you’re stuck.'},
  {name: 'Regular', hint: 15000, times: 1, min: 4, nudge: 14000, need: 3, harm: 1, ice: [5, 11000], about: 'Four letters or more. A hint if you’re really stuck.'},
  {name: 'Sharp', hint: 30000, times: 0.5, min: 4, nudge: Infinity, need: 3, harm: 1.2, ice: [6, 13000], about: '×½ points. No hints. Harder freezes.'},
  {name: 'Genius', hint: null, times: 0.25, min: 5, nudge: Infinity, need: 3, harm: 1.4, ice: [7, 15000], about: '×¼ points. Five letters or more. No hints. Brutal freezes.'}
]
export const REGULAR = 2
/** Which level would have made that round closer: -1 easier, 1 harder, 0 leave it. */
export function advice(mine, rivals, level) {
  if (!rivals.length) return 0
  const typical = rivals.reduce((a, b) => a + b, 0) / rivals.length
  if (mine > typical * 1.8 && mine > 1000 && level < LEVELS.length - 1) return 1
  if (mine < typical * 0.5 && typical > 1000 && level > 0) return -1
  return 0
}
export function scramble(word, rng = Math.random) {
  for (let i = 0; i < 50; i++) { const s = shuffle(word, rng).join(''); if (s !== word) return s }
  return word
}

export const GOLD_MOVES = 6
export const MAX_TIMES = 4 // however bonuses stack, so one lucky finale word can't decide the game
const SETS_AT = [0.12, 0.4, 0.68], SET_LASTS = 0.24

export function seeded(seed) { // mulberry32
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const shuffle = (list, rng) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
const mask = path => path.reduce((m, c) => m | (1 << c), 0)

/** Three tiles that only a few familiar words use together: hard to spot, never impossible. */
export function hardSets(solved, count, rng) {
  const all = [...solved].filter(([w]) => w.length >= 4).map(([w, path]) => ({w, path, m: mask(path)}))
  const uses = new Map()
  for (const {w, path} of all) {
    if (w.length < 5 || w.length > 8) continue
    for (let i = 0; i < path.length; i++) for (let j = i + 1; j < path.length; j++) for (let k = j + 1; k < path.length; k++) {
      const cells = [path[i], path[j], path[k]], m = mask(cells)
      if (!uses.has(m)) uses.set(m, {cells, words: all.filter(o => (o.m & m) === m).length})
    }
  }
  const out = []
  for (const [lo, hi] of [[2, 5], [1, 8], [1, 99]])
    for (const s of shuffle(uses.values(), rng)) {
      if (out.length === count) return out
      if (s.words >= lo && s.words <= hi && !out.some(o => o.cells.filter(c => s.cells.includes(c)).length > 1)) out.push(s)
    }
  return out
}

/** Everything about a round that all phones must agree on. The phone that presses Start makes it. */
export function planRound({step, mode, common, rng = Math.random}) {
  const twist = TWISTS[step], {board} = makeBoard(common, rng), solved = common.solve(board)
  const plan = {step, mode, board, gold: [], sets: []}
  if (twist.gold) {
    const busy = Array.from({length: CELLS}, (_, c) => [...solved.values()].filter(p => p.includes(c)).length)
    const good = [...busy.keys()].sort((a, b) => busy[b] - busy[a]).slice(0, 10)
    while (plan.gold.length < GOLD_MOVES) plan.gold.push(...shuffle(good, rng))
    plan.gold.length = GOLD_MOVES
  }
  if (twist.power) {
    const helps = shuffle(['double', 'reveal'], rng), harms = shuffle(['freeze', 'ink', 'flip'], rng)
    const kinds = mode === 'together' ? [helps[0], helps[1], helps[0]] : shuffle([helps[0], harms[0], harms[1]], rng)
    plan.sets = hardSets(solved, SETS_AT.length, rng).map((s, i) => ({cells: s.cells, kind: kinds[i]}))
  }
  return plan
}

const part = (ms, len) => ms / len
export const goldAt = (round, ms) => round.gold[Math.floor(part(ms, round.len) * GOLD_MOVES)] ?? null
/** The power-up on offer now, as {index, cells, kind, left (1 to 0)}, or null. */
export function setAt(round, ms) {
  const t = part(ms, round.len), index = SETS_AT.findIndex(s => t >= s && t < s + SET_LASTS)
  const set = round.sets[index]
  return set ? {index, ...set, left: 1 - (t - SETS_AT[index]) / SET_LASTS} : null
}

/**
 * Remove the used tiles, let the rest fall, and fill from the top with the best of several
 * tries so the board never goes dead. from[i] is where tile i came from, or null if new.
 */
export function crumble(board, path, common, rng) {
  const cells = new Array(CELLS), from = new Array(CELLS).fill(null), fresh = []
  for (let c = 0; c < SIZE; c++) {
    let to = SIZE - 1
    for (let r = SIZE - 1; r >= 0; r--) {
      const i = r * SIZE + c
      if (path.includes(i)) continue
      cells[to * SIZE + c] = board[i]
      from[to * SIZE + c] = i
      to--
    }
    for (; to >= 0; to--) fresh.push(to * SIZE + c)
  }
  let best = null, score = -1
  // Changing this changes what falls when an old challenge link is replayed.
  for (let t = 0; t < 12 || (t < 60 && common.solve(best.join('')).size < 12); t++) {
    const next = [...cells]
    for (const i of fresh) next[i] = BAG[Math.floor(rng() * BAG.length)]
    const s = richness(next, common)
    if (s > score) { best = next; score = s }
  }
  return {board: best.join(''), from, fresh}
}

// A find is {w: word, p: path, x: multiplier, b: board, if it had changed}.
export const worth = (f, level = LEVELS[REGULAR]) => price(f.w, level) * f.x
// Extra help lifts everyday words, but can't turn one long word into a jackpot.
const HELPED_MAX = 3000
export function price(word, {times}) {
  const base = points(word)
  return times > 1 ? Math.max(base, Math.min(base * times, HELPED_MAX)) : base * times
}
/** Together: a word counts once, at the best price anyone got. Takes [{finds, level}]. */
export function pooled(players) {
  const best = new Map()
  for (const {finds, level} of players) for (const f of finds) best.set(f.w, Math.max(best.get(f.w) ?? 0, worth(f, level)))
  return [...best.values()].reduce((a, b) => a + b, 0)
}
/** Shared target that settles at the group's own level: up when they make it, down when they don't. */
export const firstTarget = players => Math.round(25 * players ** 0.8) * 100
export const nextTarget = (target, made) => Math.max(1000, Math.round(target * (made ? 1.2 : 0.85) / 100) * 100)

/** Fill in anyone without a side, always onto the smaller one, the same way on every phone. */
export function sides(ids, chosen) {
  const out = {}, size = [0, 0]
  for (const id of ids) if (chosen[id] === 0 || chosen[id] === 1) { out[id] = chosen[id]; size[out[id]]++ }
  for (const id of [...ids].sort()) if (!(id in out)) { out[id] = size[1] < size[0] ? 1 : 0; size[out[id]]++ }
  return out
}
/** Who a power lands on. Free-for-all attacks go to the leading rival, never to whoever is last. */
export function targets(kind, mode, me, players, teams) {
  const help = POWERS[kind].help, rivals = players.filter(p => p.id !== me)
  if (mode === 'together') return players.map(p => p.id)
  if (mode === 'teams') return players.filter(p => (teams[p.id] === teams[me]) === !!help).map(p => p.id)
  if (help) return [me]
  return rivals.length ? [rivals.reduce((a, b) => (b.score > a.score ? b : a)).id] : []
}
