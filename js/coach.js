// The Tango coach: knows the techniques people use, says which one proves a square, reads a
// finished game to see what was missed, and picks what to practise next. No DOM.
import {linesOf, fillings, makeTango, tangoSigns, tangoStart} from './puzzles/tango.js'

// Easiest first. Each square is credited to the easiest technique that proves it.
//   par: seconds a fluent player needs to find and fill one on a whole board
//   pace: seconds a square to aim for in the flow of a real game. My estimates, not measurements.
export const SKILLS = {
  sign: {name: 'Signs', par: 2.5, pace: 1.2, look: 'a sign with one side filled', tip: 'A sign with one side filled always gives you the other side. = copies it, × flips it.'},
  pair: {name: 'Pairs', par: 2.5, pace: 1.2, look: 'two the same side by side', tip: 'Two the same side by side? The square at each end must be the opposite.'},
  gap: {name: 'Gaps', par: 3, pace: 1.5, look: 'two the same with a gap between', tip: 'Two the same with one gap between? The gap must be the opposite.'},
  count: {name: 'Full lines', par: 3.5, pace: 1.2, look: 'a line that has used up its suns or moons', tip: 'Once a line has all its suns, every blank left in it is a moon. And the other way round.'},
  equals: {name: 'Blank = pairs', par: 5, pace: 3, look: 'an = between two blanks', tip: 'Two blanks joined by = are a pair before you fill them. If a pair of suns won’t fit there, they are moons.'},
  cross: {name: 'Blank × pairs', par: 5.5, pace: 3.5, look: 'an × between two blanks', tip: 'Two blanks joined by × always hold one sun and one moon. Count them before you fill them.'},
  last: {name: 'Last one', par: 7, pace: 5, look: 'a line that needs just one more sun or moon', tip: 'A line needs just one more sun? Test a blank: if using the sun there breaks the rest of the line, it’s a moon.'},
  whatif: {name: 'What if', par: 9, pace: 6, look: 'a line where one choice can’t work', tip: 'Stuck? Try the wrong one in your head. If the line can’t be finished, it’s the other one. Start with matching ends.'}
}
export const ORDER = Object.keys(SKILLS)
const RANK = Object.fromEntries(ORDER.map((s, i) => [s, i]))
const one = v => (v ? 'moon' : 'sun'), many = v => one(v) + 's'

const cache = new Map()
function shapes(n) {
  if (!cache.has(n)) cache.set(n, {lines: linesOf(n), all: fillings(n)})
  return cache.get(n)
}
/** Each square that can be proved from one line, as {c, v, skill, line, from, why}. `from` is the
    evidence. Squares nobody could prove yet are left out, however obvious the answer. */
export function proofs(n, grid, signs) {
  const {lines, all} = shapes(n), half = n / 2, found = new Map()
  const add = (skill, line, c, v, from, why) => {
    if (grid[c] < 0 && !(found.has(c) && RANK[found.get(c).skill] <= RANK[skill])) found.set(c, {c, v, skill, line, from, why})
  }
  lines.forEach((line, l) => {
    const v = line.map(c => grid[c]), word = l < n ? 'row' : 'column', count = [0, 1].map(s => v.filter(x => x === s).length)
    if (!v.includes(-1)) return
    const inLine = signs.flatMap(([a, b, same]) => { const i = line.indexOf(a), j = line.indexOf(b); return i < 0 || j < 0 ? [] : [[i, j, same]] })
    for (const [i, j, same] of inLine) for (const [a, b] of [[i, j], [j, i]]) if (v[a] >= 0) {
      const s = same ? v[a] : 1 - v[a]
      add('sign', line, line[b], s, [line[a]], `${same ? '= means they match' : '× means they differ'}, and the other side is a ${one(v[a])}. So this is a ${one(s)}.`)
    }
    for (let i = 0; i < n; i++) for (const s of [0, 1]) {
      if (v[i] === s && v[i + 1] === s) for (const k of [i - 1, i + 2]) if (k >= 0 && k < n)
        add('pair', line, line[k], 1 - s, [line[i], line[i + 1]], `Two ${many(s)} side by side. A third would break the rule, so this is a ${one(1 - s)}.`)
      if (v[i] === s && v[i + 2] === s)
        add('gap', line, line[i + 1], 1 - s, [line[i], line[i + 2]], `A ${one(s)} on each side. Another one between them makes three together, so this is a ${one(1 - s)}.`)
    }
    for (const s of [0, 1]) if (count[s] === half) line.forEach((c, i) => {
      if (v[i] < 0) add('count', line, c, 1 - s, line.filter((_, k) => v[k] === s), `This ${word} already has its ${half} ${many(s)}, so every blank left is a ${one(1 - s)}.`)
    })
    const blankPairs = inLine.filter(([i, j]) => v[i] < 0 && v[j] < 0)
    for (const [i, j, same] of blankPairs) if (same) for (const s of [0, 1]) {
      const beside = [i - 1, j + 1].filter(k => v[k] === s)
      for (const k of [i, j]) {
        if (beside.length) add('equals', line, line[k], 1 - s, beside.map(b => line[b]), `= makes these two match. A pair of ${many(s)} next to that ${one(s)} would be three together, so both are ${many(1 - s)}.`)
        else if (count[s] === half - 1) add('equals', line, line[k], 1 - s, line.filter((_, m) => v[m] === s), `= makes these two match, but this ${word} only has room for one more ${one(s)}. So both are ${many(1 - s)}.`)
      }
    }
    const apart = [] // × pairs that don't share a square
    for (const p of blankPairs) if (!p[2] && !apart.some(q => q.includes(p[0]) || q.includes(p[1]))) apart.push(p.slice(0, 2))
    if (apart.length) for (const s of [0, 1]) if (count[s] + apart.length === half) {
      const held = apart.flat()
      line.forEach((c, i) => {
        if (v[i] < 0 && !held.includes(i)) add('cross', line, c, 1 - s, [...held, ...v.flatMap((x, k) => (x === s ? [k] : []))].map(k => line[k]),
          `${apart.length > 1 ? 'Each × pair holds' : 'The × pair holds'} one ${one(s)}. Count ${apart.length > 1 ? 'those' : 'that'} and this ${word} has all ${half}, so this is a ${one(1 - s)}.`)
      })
    }
    const ways = all.filter(w => w.every((x, i) => v[i] < 0 || v[i] === x) && inLine.every(([i, j, same]) => (w[i] === w[j]) === same))
    if (ways.length) line.forEach((c, i) => {
      if (v[i] >= 0 || !ways.every(w => w[i] === ways[0][i])) return
      const right = ways[0][i], wrong = 1 - right
      if (count[wrong] === half - 1) {
        // Using up the last one here makes every other blank `right`. Show what that breaks.
        const full = v.map((x, k) => (k === i ? wrong : x < 0 ? right : x)), t = full.findIndex((x, k) => k > 1 && x === full[k - 1] && x === full[k - 2])
        const from = t > 0 ? [t - 2, t - 1, t] : inLine.find(([a, b, same]) => (full[a] === full[b]) !== same)?.slice(0, 2) ?? []
        add('last', line, c, right, from.filter(k => k !== i).map(k => line[k]), `Only one ${one(wrong)} left for this ${word}. Use it here and all the other blanks are ${many(right)}, which ${t > 0 ? 'makes three together' : 'breaks a sign'}. So this is a ${one(right)}.`)
      } else add('whatif', line, c, right, line.filter((_, k) => v[k] >= 0), `Try a ${one(wrong)} here and there’s no way to finish this ${word}. So this is a ${one(right)}.`)
    })
  })
  return found
}
/** The easiest thing to do next, or undefined. */
export const easiest = found => [...found.values()].sort((a, b) => RANK[a.skill] - RANK[b.skill])[0]
/** How many more squares follow from filling in `group`: only ones it made possible, and only
    what the four basic techniques can see. */
export function opens(n, grid, signs, found, group) {
  const next = [...grid]
  let more = group, count = -group.length
  while (more.length) {
    for (const s of more) next[s.c] = s.v
    count += more.length
    more = [...proofs(n, next, signs).values()].filter(s => RANK[s.skill] < 4 && !found.has(s.c))
  }
  return count
}
/** The step most worth pointing out: the most squares for the thought it takes. One that breaks
    the board open beats an easier one that goes nowhere. */
export function best(n, grid, signs, found = proofs(n, grid, signs)) {
  const groups = new Map()
  for (const s of found.values()) groups.set(keyOf(s), [...(groups.get(keyOf(s)) ?? []), s])
  let top, most = 0
  for (const group of groups.values()) {
    const more = opens(n, grid, signs, found, group), worth = (group.length + more) / SKILLS[group[0].skill].par
    if (worth > most) { most = worth; top = {...group[0], opens: more} }
  }
  return top
}
const keyOf = s => `${s.skill} ${s.line[0]} ${s.line[1]} ${s.v}`

// ---- reading a finished game ------------------------------------------------------
const SETTLED = 8000
/** log: {at, shown} when the puzzle comes and goes, {at, c, v, hint?} for a square, {at, clear}.
    Returns the moments that cost time, dearest first, each with the proof that was on offer. */
export function review(p, log) {
  const n = p.n, signs = tangoSigns(p), answer = [...p.answer].map(Number), grid = tangoStart(p), fixed = new Set(p.given)
  let since = null, spent = 0 // counts only time with this puzzle on screen
  const raw = []
  for (const e of log) {
    if (since !== null) spent += e.at - since
    since = e.shown === false ? null : e.shown || since !== null ? e.at : null
    if (e.shown !== undefined) continue
    raw.push({...e, time: spent})
  }
  // Some people tap first and decide after, as the second tap is free. So a square only counts
  // as played once it has been left alone for a while.
  const moves = raw.filter((e, i) => {
    if (e.clear || e.hint) return true
    const next = raw.slice(i + 1).find(x => x.clear || x.c === e.c)
    return !next || next.clear || next.hint || next.time - e.time >= SETTLED
  })
  const plays = [], moments = []
  let free = 0, prev = null, open = new Map(), born = new Map() // born: square -> how many had been filled when it became provable // open: wrong squares still on the board
  for (const m of moves) {
    const think = m.time - free
    free = m.time
    if (m.clear) { grid.forEach((_, c) => { if (!fixed.has(c)) grid[c] = -1 }); open.clear(); continue }
    const before = grid.map((v, c) => (v === answer[c] ? v : -1)), found = proofs(n, before, signs), step = found.get(m.c), next = easiest(found)
    for (const c of found.keys()) if (!born.has(c)) born.set(c, plays.length)
    if (open.has(m.c) && m.v !== 1 - answer[m.c]) { open.get(m.c).ms += Math.min(60000, m.time - open.get(m.c).at); open.delete(m.c) }
    const changed = grid[m.c] !== m.v
    grid[m.c] = m.v
    if (m.hint) fixed.add(m.c)
    if (m.v < 0 || !changed) continue
    const note = (kind, show, ms) => { if (show) { const x = {kind, ms, at: m.time, n, signs, grid: before, step: show, c: m.c, v: m.v}; moments.push(x); return x } }
    if (m.hint) note('hint', before[m.c] < 0 && step ? step : next, think)
    else if (m.v !== answer[m.c]) { const x = note(step ? 'wrong' : 'guess', step ?? next, 0); if (x) open.set(m.c, x) }
    else if (before[m.c] < 0) {
      // Was there another square ready in the line just played, and did they take one there?
      const near = c => prev !== null && (Math.floor(c / n) === Math.floor(prev / n) || c % n === prev % n)
      plays.push({skill: step?.skill, think, there: [...new Set([...found.values()].map(f => f.skill))], could: [...found.keys()].some(near), stayed: near(m.c)})
      prev = m.c
      if (!step) note('lucky', next, 2000)
      else moments.push({kind: 'slow', ms: think - SKILLS[next.skill].pace * 1000, think, age: plays.length - 1 - (born.get(next.c) ?? 0), at: m.time, n, signs, grid: before, step: next, c: m.c, v: m.v})
    }
  }
  for (const x of open.values()) x.ms += Math.min(60000, spent - x.at)
  // Measured against a quick pace, not against their own, or someone slow all over looks perfect.
  const cost = {}, kept = moments.filter(x => x.kind !== 'slow' || x.ms > 1500).sort((a, b) => b.ms - a.ms)
  for (const x of kept) cost[x.step.skill] = (cost[x.step.skill] ?? 0) + x.ms
  return {ms: spent, plays, moments: kept, cost, worst: Object.keys(cost).sort((a, b) => cost[b] - cost[a])[0]}
}
export function caption({kind, think, age, c, v}) {
  const put = one(v)
  return kind === 'slow' ? `You searched for ${(think / 1000).toFixed(1)} seconds. This one ${age > 0 ? `had been there for ${age} ${age === 1 ? 'move' : 'moves'}` : 'had just appeared'}.` : kind === 'hint' ? 'You took a hint.'
    : kind === 'wrong' ? `You put a ${put} here.` : kind === 'guess' ? `You guessed a ${put} and it was wrong. This square was ready instead.`
    : 'Right, but a guess: nothing proved it yet. This square was ready instead.'
}

/** Where the time went, technique by technique, dearest first. `over` is time beyond a quick pace. */
export function breakdown(plays) {
  return ORDER.map(skill => {
    const own = plays.filter(x => x.skill === skill), total = own.reduce((t, x) => t + x.think, 0)
    return {skill, count: own.length, total, each: total / own.length, over: total - own.length * SKILLS[skill].pace * 1000}
  }).filter(x => x.count).sort((a, b) => b.over - a.over)
}
const COUNTING = ['count', 'cross', 'last', 'whatif'] // the rest can be seen from the squares next door
/** What they aren't seeing, and where to look for it. Nobody sees a square and leaves it, so a
    slow move always means the square went unnoticed. */
export function blindSpot(plays) {
  const mean = a => a.reduce((t, x) => t + x.think, 0) / a.length, s = ms => `${(ms / 1000).toFixed(1)}s`
  const known = plays.filter(x => x.skill), counted = known.filter(x => COUNTING.includes(x.skill)), beside = known.filter(x => !COUNTING.includes(x.skill))
  const often = a => a.filter(x => x.think > 2000).length >= 3 // one long stall isn't a blind spot
  if (counted.length >= 3 && beside.length >= 3) {
    const a = mean(counted), b = mean(beside)
    if (a > b * 1.6 && (a - b) * counted.length > 4000 && often(counted)) return `You’re not noticing when a line fills up. The ${counted.length} squares that needed counting took ${s(a)} each. The ones you can see from their neighbours took ${s(b)}. Each time you fill a square, count its row and its column.`
    if (b > a * 1.6 && (b - a) * beside.length > 4000 && often(beside)) return `You’re quick at counting lines, but slow to see what neighbours give you: ${s(b)} each, against ${s(a)}. Each time you fill a square, look at the two squares on every side of it, and any sign it touches.`
  }
  const near = plays.filter(x => x.stayed && x.could), away = plays.filter(x => x.could && !x.stayed)
  if (near.length >= 4 && away.length >= 4 && mean(away) > mean(near) + 400) return `${away.length} times, the square you’d just filled gave you another in the same row or column, and you missed it. Finding one somewhere else took ${s(mean(away))}, against ${s(mean(near))}. Look along both lines before you look away.`
  const long = plays.filter(x => x.think > 2000)
  if (long.length >= 4) {
    const there = ORDER.map(k => [k, long.filter(x => x.there.includes(k)).length]).sort((a, b) => b[1] - a[1])[0]
    return `You had ${long.length} long searches. In ${there[1]} of them you missed ${SKILLS[there[0]].look}. ${SKILLS[there[0]].tip}`
  }
  if (mean(plays) > 1300) return `You’re steady at ${s(mean(plays))} a square, with no blind spot. Start looking for the next square while you’re still tapping this one.`
  return 'Quick all the way through, with no blind spot. To go faster, look for the next square while you’re still tapping this one.'
}

// ---- what to practise -------------------------------------------------------------
export const fresh = () => ({skills: Object.fromEntries(ORDER.map(s => [s, {tries: [], missed: 0, seen: false, hunt: false}])), games: [], sprint: 0})
/** Whatever was saved, made safe to use. */
export function restore(saved) {
  const store = fresh(), num = v => (Number.isFinite(v) ? Math.max(0, v) : 0)
  for (const s of ORDER) {
    const r = saved?.skills?.[s]
    if (r) store.skills[s] = {tries: (Array.isArray(r.tries) ? r.tries : []).slice(-6).map(t => ({ok: !!t?.ok, ms: num(t?.ms), hunt: !!t?.hunt})), missed: Math.min(3, num(r.missed)), seen: !!r.seen, hunt: !!r.hunt}
  }
  store.sprint = num(saved?.sprint)
  if (Array.isArray(saved?.games)) store.games = saved.games.filter(g => g && Number.isFinite(g.ms) && g.size).slice(-60)
  return store
}
export const parFor = (skill, hunt) => SKILLS[skill].par * 1000 * (hunt ? 1 : 0.7)
/** 0 to 1: how reliably and quickly the last six went. Only whole-board drills can reach 1. */
export const strength = (store, s) => store.skills[s].tries.reduce((t, x) => t + (x.ok ? Math.min(1, parFor(s, x.hunt) / Math.max(1, x.ms)) * (x.hunt ? 1 : 0.6) : 0), 0) / 6
export const grade = (store, s) => { const r = store.skills[s], v = strength(store, s); return !r.tries.length ? 'New' : v >= 0.8 ? 'Cracked' : v >= 0.5 ? 'Quick' : 'Learning' }
export function record(store, s, ok, ms) {
  const r = store.skills[s]
  r.tries = [...r.tries, {ok, ms: Math.round(ms), hunt: r.hunt}].slice(-6)
  r.missed = ok ? Math.max(0, r.missed - 0.5) : Math.min(3, r.missed + 0.5)
  const two = r.tries.slice(-2)
  if (two.length === 2 && two.every(t => t.hunt === r.hunt)) {
    if (!r.hunt && two.every(t => t.ok && t.ms < parFor(s, false) * 2.5)) r.hunt = true // ready for the whole board
    else if (r.hunt && two.every(t => !t.ok)) r.hunt = false // back to one line for a bit
  }
}
export const missed = (store, s) => { store.skills[s].missed = Math.min(3, store.skills[s].missed + 1) }
/** The techniques in play: the first four, then each one as the one before it settles, plus any missed in a race. */
export const unlocked = store => ORDER.filter((s, i) => i < 4 || store.skills[s].seen || store.skills[s].missed > 0 || strength(store, ORDER[i - 1]) >= 0.3)
/** due: skill -> turn it should come back, for ones just got wrong. */
export function pickSkill(store, {turn, last, due, focus}, rng = Math.random) {
  const back = ORDER.find(s => due.get(s) <= turn)
  if (back) return back
  if (focus && rng() < 0.6) return focus
  const open = unlocked(store), list = open.length > 1 ? open.filter(s => s !== last) : open
  const weight = list.map(s => 0.12 + (1 - strength(store, s)) + store.skills[s].missed * 0.6)
  let at = rng() * weight.reduce((a, b) => a + b)
  return list.find((_, i) => (at -= weight[i]) < 0) ?? list.at(-1)
}
/** A part-solved board where `skill` is the easiest way on, so nothing simpler gives it away. */
export function position(skill, rng = Math.random) {
  for (let k = 0; k < 600; k++) {
    const p = makeTango('medium', rng), signs = tangoSigns(p), grid = tangoStart(p), spots = []
    while (grid.includes(-1)) {
      const found = proofs(p.n, grid, signs), step = easiest(found)
      if (step.skill === skill) spots.push({n: p.n, signs, grid: [...grid], found, step})
      const same = [...found.values()].filter(f => f.skill === step.skill), go = same[Math.floor(rng() * same.length)]
      grid[go.c] = go.v
    }
    if (spots.length) return spots[Math.floor(rng() * Math.min(3, spots.length))] // early on, while there's plenty of board to search
  }
  return null
}
/** Of a few puzzles, the one that needs the weakest techniques most. */
export function practicePuzzle(store, rng = Math.random) {
  let best = null, top = -1
  for (let k = 0; k < 8; k++) {
    const p = makeTango('medium', rng), signs = tangoSigns(p), grid = tangoStart(p)
    let need = 0
    while (grid.includes(-1)) { const step = easiest(proofs(p.n, grid, signs)); grid[step.c] = step.v; if (RANK[step.skill] > 2) need += 1 - strength(store, step.skill) }
    if (need > top) { top = need; best = p }
  }
  return best
}
/** A puzzle the four basic techniques finish, for going flat out. */
export function sprintPuzzle(rng = Math.random) {
  for (;;) {
    const p = makeTango('medium', rng), signs = tangoSigns(p), grid = tangoStart(p)
    for (let step; grid.includes(-1) && RANK[(step = easiest(proofs(p.n, grid, signs))).skill] < 4;) grid[step.c] = step.v
    if (!grid.includes(-1)) return p
  }
}
