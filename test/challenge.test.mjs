import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeRace, solvePatches, fits} from '../js/puzzles.js'
import {Lexicon} from '../js/words.js'
import {planRound, TWISTS, crumble, seeded} from '../js/rules.js'
import {pack, unpack, ranked, ghostRun} from '../js/challenge.js'
const read = f => readFileSync(new URL(`../data/${f}.txt`, import.meta.url), 'utf8')
const unzip = read('unzip').split('\n'), sumbreak = read('sumbreak').trim().split('\n'), common = new Lexicon(read('common'))
const person = (n, name = 'Ada') => ({name, level: 2, penalty: 15000, splits: Array.from({length: n}, (_, i) => 12300 + i * 4100)})
const tidy = ({unique, clues, answer, ...p}) => p.kind === 'patches' ? {...p, clues: clues.toSorted((a, b) => a.c - b.c), answer: [...answer].sort()} : {...p, answer}

test('races survive the trip, and links stay short', () => {
  for (const [size, each] of [['small', 1], ['medium', 1], ['medium', 2], ['large', 5]]) for (let k = 0; k < (each > 2 ? 1 : 15); k++) {
    const puzzles = makeRace({counts: {zip: each, patches: each, tango: each, unzip: each, sumbreak: each}, size, unzip, sumbreak}), c = {kind: 'race', puzzles, players: [person(puzzles.length), person(puzzles.length, 'Zoë 🦊')]}
    const text = pack(c), back = unpack(text)
    assert.deepEqual(back.puzzles.map(tidy), puzzles.map(tidy))
    for (const p of back.puzzles) if (p.kind === 'patches') assert.equal(new Set(p.answer.map(a => fits(a, p))).size, p.clues.length)
    assert.deepEqual(back.players.map(({time, ...p}) => p), c.players)
    assert.match(text, /^[\w-]+$/)
    if (!k) console.log(`${size} ×${each}: ${text.length} characters`)
    assert.ok(text.length < (each > 2 ? 1400 : 500))
  }
})
test('word rounds survive the trip', () => {
  for (const step of TWISTS.keys()) {
    const plan = planRound({step, mode: 'versus', common}), finds = [...common.solve(plan.board).values()].slice(0, 40).map((p, i) => ({p: [...p], x: [1, 2, 4][i % 3], t: i * 1500}))
    const c = {kind: 'words', r: 987654321, len: 60000, step, board: plan.board, gold: plan.gold, sets: plan.sets.map(({kind, cells}) => ({kind, cells: [...cells]})), players: [{name: 'Bo', level: 4, score: 123400, finds}]}
    const text = pack(c); assert.deepEqual(unpack(text), c)
    if (!step) console.log(`40 words: ${text.length} characters`)
  }
})
test('damaged or invented links are refused, never thrown', () => {
  const text = pack({kind: 'race', puzzles: makeRace({counts: {zip: 1, patches: 1, tango: 1, unzip: 1, sumbreak: 1}, size: 'medium', unzip, sumbreak}), players: [person(5)]})
  for (const bad of ['', '!!', 'abc', text.slice(0, -4), text.slice(0, 40), text.replace(/.(.)$/, (m, a) => (m[0] === 'A' ? 'B' : 'A') + a), text + 'AAAA']) assert.equal(unpack(bad), null)
  for (let i = 0; i < 3000; i++) unpack(Array.from({length: 60}, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_'[Math.floor(Math.random() * 64)]).join(''))
})
test('ghosts run at the pace they really did', () => {
  const p = {...person(3), time: 15000 + 12300 + 16400 + 20500}
  assert.deepEqual(ghostRun(p, 0).done, [false, false, false])
  assert.deepEqual(ghostRun(p, 12300).done, [true, false, false]); assert.ok(Math.abs(ghostRun(p, 12300 + 8200).part - 0.5) < 0.01)
  assert.deepEqual(ghostRun(p, 50000).done, [true, true, true]); assert.equal(ghostRun(p, 50000).time, null); assert.equal(ghostRun(p, 64200).time, 64200)
  assert.deepEqual(ranked({kind: 'race', players: [{time: 5}, {time: 2}]}).players.map(q => q.time), [2, 5])
})
test('falling-tiles rounds replay to exactly the same words', () => {
  for (let k = 0; k < 60; k++) {
    const plan = planRound({step: 1, mode: 'versus', common}), r = Math.floor(Math.random() * 1e9), finds = [], said = []
    const play = (live, i, p) => crumble(live, p, common, seeded(r + i + 1)).board
    for (let i = 0, live = plan.board; i < 12; i++) {
      const all = [...common.solve(live)], [w, p] = all[Math.floor(Math.random() * all.length)]
      finds.push({p: [...p], x: 1, t: i * 1000}); said.push(w); live = play(live, i, p)
    }
    const c = unpack(pack({kind: 'words', r, len: 60000, step: 1, board: plan.board, gold: [], sets: [], players: [{name: 'A', level: 2, score: 1, finds}]}))
    let live = c.board
    assert.deepEqual(c.players[0].finds.map((f, i) => { const w = f.p.map(x => live[x]).join(''); live = play(live, i, f.p); return w }), said)
  }
})
