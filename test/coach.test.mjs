import test from 'node:test'
import assert from 'node:assert/strict'
import {makeTango, tangoSigns, tangoStart} from '../js/puzzles.js'
import {SKILLS, ORDER, proofs, easiest, best, opens, breakdown, blindSpot, sprintPuzzle, review, fresh, restore, record, missed, strength, grade, unlocked, pickSkill, position, practicePuzzle} from '../js/coach.js'

const row = (text, signs = []) => { const grid = Array(36).fill(-1); [...text].forEach((ch, i) => { grid[i] = {S: 0, M: 1, _: -1}[ch] }); return proofs(6, grid, signs) }
const says = (text, c, signs) => { const f = row(text, signs).get(c); return f && [f.skill, 'SM'[f.v]] }
test('each technique is named, with the right answer', () => {
  assert.deepEqual(says('S_____', 1, [[0, 1, false]]), ['sign', 'M'])
  assert.deepEqual(says('_SS___', 0), ['pair', 'M']); assert.deepEqual(says('_SS___', 3), ['pair', 'M'])
  assert.deepEqual(says('S_S___', 1), ['gap', 'M'])
  assert.deepEqual(says('SSMS__', 5), ['count', 'M'])
  assert.deepEqual(says('__S___', 0, [[0, 1, true]]), ['equals', 'M'])
  assert.deepEqual(says('SM_S__', 5, [[4, 5, true]]), ['equals', 'M'])
  assert.deepEqual(says('SMS___', 5, [[3, 4, false]]), ['cross', 'M'])
  assert.deepEqual(says('SM_S__', 2), undefined)
  assert.deepEqual(says('S____S', 1), ['last', 'M']) // matching ends, one sun left
  assert.equal(row('______').size, 0)
})
for (const [size, count] of [['small', 60], ['medium', 60], ['large', 12]]) test(`${size}: every proof is true and there is always a next step`, () => {
  for (let k = 0; k < count; k++) {
    const p = makeTango(size), signs = tangoSigns(p), grid = tangoStart(p)
    while (grid.includes(-1)) {
      const found = proofs(p.n, grid, signs), step = easiest(found)
      assert.ok(step)
      for (const f of found.values()) { assert.equal(f.v, +p.answer[f.c]); assert.ok(f.line.includes(f.c) && !f.from.includes(f.c) && f.why.endsWith('.')) }
      grid[step.c] = step.v
    }
  }
})
test('drill boards need exactly the technique being drilled', () => {
  for (const s of ORDER) {
    const t = performance.now()
    for (let k = 0; k < 15; k++) { const q = position(s); assert.equal(q.step.skill, s); assert.equal(easiest(q.found).skill, s); assert.ok([...q.found.values()].every(f => ORDER.indexOf(f.skill) >= ORDER.indexOf(s))) }
    console.log(`${s}: ${((performance.now() - t) / 15).toFixed(0)}ms a board`)
  }
})
/** Plays a puzzle by the book, `each` ms a square, with `odd` able to change how one square goes. */
function played(p, each, odd = () => {}) {
  const signs = tangoSigns(p), grid = tangoStart(p), log = [{at: 0, shown: true}]
  let at = 0
  for (let k = 0; grid.includes(-1); k++) {
    const step = easiest(proofs(p.n, grid, signs)), extra = odd(k, step, log, grid) ?? 0
    at = Math.max(at, log.at(-1).at) + each + extra
    if (step.v) log.push({at: at - 200, c: step.c, v: 0}) // through a sun to a moon
    log.push({at, c: step.c, v: step.v})
    grid[step.c] = step.v
  }
  return log
}
test('a clean game has nothing to report', () => {
  for (let k = 0; k < 20; k++) { const p = makeTango('medium'), r = review(p, played(p, 1500)); assert.deepEqual(r.moments, []); assert.equal(r.plays.length, 36 - p.given.length); assert.ok(r.plays.every(x => x.skill)) }
})
test('getting stuck, mistakes, guesses and hints are spotted and blamed on the right technique', () => {
  for (let k = 0; k < 20; k++) {
    const p = makeTango('medium'), signs = tangoSigns(p)
    let want
    let r = review(p, played(p, 1500, (i, step) => { if (i === 9) { want = step; return 20000 } }))
    assert.equal(r.moments.length, 1); assert.equal(r.moments[0].kind, 'slow'); assert.equal(r.worst, want.skill); assert.ok(Math.abs(r.moments[0].ms - (21500 - SKILLS[want.skill].pace * 1000)) < 300)
    // wrong for ten seconds, then put right
    r = review(p, played(p, 1500, (i, step, log) => { if (i === 5) { want = step; const at = log.at(-1).at; log.push({at: at + 1500, c: step.c, v: 1 - step.v}); return 10000 } }))
    assert.ok(r.moments.some(m => m.kind === 'wrong' && m.step.skill === want.skill && m.c === want.c && m.ms > 9000))
    const start = tangoStart(p), found = proofs(6, start, signs), c = start.findIndex((v, i) => v < 0 && !found.has(i))
    if (c >= 0) for (const [v, kind] of [[+p.answer[c], 'lucky'], [1 - p.answer[c], 'guess']]) {
      r = review(p, [{at: 0, shown: true}, {at: 2000, c, v}]); assert.equal(r.moments[0].kind, kind); assert.equal(r.moments[0].step.skill, easiest(found).skill)
    }
    const step = easiest(found)
    r = review(p, [{at: 0, shown: true}, {at: 9000, c: step.c, v: step.v, hint: true}]); assert.equal(r.moments[0].kind, 'hint'); assert.equal(r.moments[0].ms, 9000)
  }
})
test('tapping first and deciding after is not a mistake', () => {
  for (let k = 0; k < 20; k++) {
    const p = makeTango('medium'), signs = tangoSigns(p), grid = tangoStart(p), log = [{at: 0, shown: true}]
    let at = 0
    while (grid.includes(-1)) { // tap everything provable as a sun, then come back and fix the moons
      const steps = [...proofs(6, grid, signs).values()]
      for (const s of steps) log.push({at: at += 250, c: s.c, v: 0})
      at += 1200
      for (const s of steps) { if (s.v) log.push({at: at += 150, c: s.c, v: 1}); grid[s.c] = s.v }
    }
    assert.deepEqual(review(p, log).moments.filter(m => m.kind !== 'slow'), [])
  }
})
test('someone slow all over is told where the time went, not that they were perfect', () => {
  for (let k = 0; k < 20; k++) {
    const p = makeTango('medium'), r = review(p, played(p, 4500)), parts = breakdown(r.plays) // every square evenly slow
    assert.ok(r.moments.length > 5 && r.moments.every(m => m.kind === 'slow')); assert.ok(r.worst)
    assert.equal(parts.reduce((t, x) => t + x.count, 0), r.plays.length); assert.ok(parts[0].over > 5000)
    assert.ok(Math.abs(parts.reduce((t, x) => t + x.total, 0) - r.ms) < 300); assert.doesNotMatch(blindSpot(r.plays), /Quick all the way/)
    assert.match(blindSpot(review(p, played(p, 900)).plays), /Quick all the way/)
    assert.match(blindSpot(review(p, played(p, 1600)).plays), /steady/)
  }
  const jumpy = Array.from({length: 20}, (_, i) => ({skill: 'pair', think: i % 2 ? 4000 : 1000, there: ['pair'], could: true, stayed: !(i % 2)}))
  assert.match(blindSpot(jumpy), /^10 times.*4\.0s, against 1\.0s/)
  // A real game: quick with neighbours, slow to notice full lines
  const real = [['count', 6, 5300], ['gap', 1, 2900], ['last', 2, 5200], ['pair', 11, 1200], ['sign', 8, 1000], ['cross', 1, 1800]].flatMap(([skill, n, think]) => Array(n).fill({skill, think, there: [skill], could: true, stayed: true}))
  const stall = real.map((x, i) => ({...x, think: i ? 1000 : 30000})); assert.doesNotMatch(blindSpot(stall), /fills up|neighbours/)
  assert.match(blindSpot(real), /line fills up. The 9 squares that needed counting took 4\.9s each.*1\.2s/)
})
test('sprint boards need only the basics', () => {
  for (let k = 0; k < 20; k++) { const p = sprintPuzzle(), signs = tangoSigns(p), g = tangoStart(p); while (g.includes(-1)) { const s = easiest(proofs(6, g, signs)); assert.ok(ORDER.indexOf(s.skill) < 4); g[s.c] = s.v } }
})
test('hints point at what opens the board up', () => {
  let easy = 0, good = 0, count = 0, slowest = 0
  for (let k = 0; k < 60; k++) {
    const p = makeTango('medium'), signs = tangoSigns(p), grid = tangoStart(p)
    while (grid.filter(v => v < 0).length > 8) {
      const found = proofs(6, grid, signs), t = performance.now(), b = best(6, grid, signs, found); slowest = Math.max(slowest, performance.now() - t)
      assert.equal(b.v, +p.answer[b.c]); assert.ok(b.opens >= 0)
      const e = easiest(found); easy += opens(6, grid, signs, found, [...found.values()].filter(s => s.skill === e.skill && s.line === e.line && s.v === e.v)); good += b.opens; count++
      grid[e.c] = e.v
    }
  }
  console.log(`squares opened up: ${(good / count).toFixed(1)} by the hint, ${(easy / count).toFixed(1)} by the easiest square; slowest ${slowest.toFixed(0)}ms`)
  assert.ok(good > easy * 1.2)
})
test('time on other puzzles is not counted', () => {
  const p = makeTango('medium'), log = played(p, 1500).map((e, i) => (i > 4 ? {...e, at: e.at + 60000} : e)), cut = log[4].at
  log.splice(5, 0, {at: cut + 10, shown: false}, {at: cut + 60010, shown: true})
  const r = review(p, log); assert.deepEqual(r.moments, []); assert.ok(r.ms < 60000)
})
test('practice moves from one line to the whole board, unlocks more, and leans on weak spots', () => {
  const store = fresh()
  assert.deepEqual(unlocked(store), ['sign', 'pair', 'gap', 'count']); assert.equal(grade(store, 'gap'), 'New')
  for (let i = 0; i < 2; i++) record(store, 'gap', true, 1500)
  assert.ok(store.skills.gap.hunt)
  for (let i = 0; i < 6; i++) { record(store, 'gap', true, 1500); record(store, 'count', true, 1500) }
  assert.equal(grade(store, 'gap'), 'Cracked'); assert.ok(unlocked(store).includes('equals'))
  record(store, 'gap', false, 9000); record(store, 'gap', false, 9000); assert.ok(!store.skills.gap.hunt)
  missed(store, 'last'); missed(store, 'last'); assert.ok(unlocked(store).includes('last'))
  const picks = {}; let last = null
  for (let i = 0; i < 4000; i++) { last = pickSkill(store, {turn: i, last, due: new Map()}); picks[last] = (picks[last] ?? 0) + 1 }
  assert.ok(picks.last > picks.gap * 1.5, JSON.stringify(picks))
  assert.equal(pickSkill(store, {turn: 5, last: 'sign', due: new Map([['pair', 5]])}), 'pair')
  assert.deepEqual(restore(JSON.parse(JSON.stringify(store))), store)
  for (const junk of [null, 3, {skills: {gap: {tries: 'x', missed: 'y'}}, games: [null, {}]}]) assert.ok(strength(restore(junk), 'gap') === 0)
  assert.equal(practicePuzzle(store).n, 6)
})
