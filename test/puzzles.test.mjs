import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeZip, solveZip, ZipLine, makePatches, solvePatches, fits, overlap, makeRace, validPuzzle, SIZES} from '../js/puzzles.js'
const nine = readFileSync(new URL('../data/nine.txt', import.meta.url), 'utf8').split('\n')
const median = a => a.toSorted((x, y) => x - y)[a.length >> 1]
const timed = (n, f) => { const out = [], ms = []; for (let i = 0; i < n; i++) { const t = performance.now(); out.push(f()); ms.push(performance.now() - t) } return [out, `median ${median(ms).toFixed(0)}ms, slowest ${Math.max(...ms).toFixed(0)}ms`] }

for (const size of Object.keys(SIZES)) {
  test(`${size} zips can be drawn and have one answer`, () => {
    const [list, ms] = timed(60, () => makeZip(size))
    for (const p of list) {
      assert.ok(validPuzzle(p))
      const line = new ZipLine(p)
      for (const c of p.answer.slice(1)) assert.ok(line.can(c) && line.go(c))
      assert.ok(line.solved)
    }
    const one = list.filter(p => p.unique).length
    console.log(`zip ${size}: ${one}/60 unique, ${median(list.map(p => p.nums.length))} numbers, ${median(list.map(p => p.walls.length))} walls, ${ms}`)
    assert.ok(one >= 54)
  })
  test(`${size} patches fill the grid and have one answer`, () => {
    const [list, ms] = timed(60, () => makePatches(size))
    for (const p of list) {
      assert.ok(validPuzzle(p))
      assert.equal(p.answer.reduce((s, a) => s + a[2] * a[3], 0), p.n ** 2)
      assert.equal(new Set(p.answer.map(a => fits(a, p))).size, p.clues.length)
      assert.ok(p.answer.every((a, i) => p.answer.every((b, j) => i === j || !overlap(a, b))))
      if (p.unique) assert.equal(solvePatches(p).length, 1)
    }
    const one = list.filter(p => p.unique).length
    console.log(`patches ${size}: ${one}/60 unique, ${median(list.map(p => p.clues.length))} clues, ${median(list.map(p => p.clues.filter(q => !q.a).length))} hidden numbers, ${ms}`)
    assert.ok(one >= 57)
  })
}
test('zip line: order, walls, retracing, straight runs and corners', () => {
  const p = {n: 5, nums: [0, 4, 24], walls: ['10-15'], answer: []}, z = new ZipLine(p)
  assert.ok(z.go(3)); assert.deepEqual(z.path, [0, 1, 2, 3])     // a fast swipe fills the gap
  assert.ok(z.go(1)); assert.deepEqual(z.path, [0, 1])           // slide back to undo
  assert.ok(z.go(7, -1)); assert.deepEqual(z.path, [0, 1, 6, 7]) // cut a corner, leaning down
  z.path = [0, 5, 10]; assert.equal(z.go(15), false)              // wall
  z.path = [0, 1, 2, 3, 4, 9, 14, 19]; assert.equal(z.go(24), false) // last number only when full
})
test('hints always lead to the answer', () => {
  const p = makeZip('medium'), z = new ZipLine(p)
  for (let i = 0; i < 40 && !z.solved; i++) z.hint()
  assert.deepEqual(z.path, p.answer)
})
test('a race has exactly what was asked for, small enough to send', () => {
  const counts = {zip: 5, patches: 5, anagram: 5}, [[race], ms] = timed(1, () => makeRace({counts, size: 'large', nine}))
  for (const k in counts) assert.equal(race.filter(p => p.kind === k).length, 5)
  assert.ok(race.every(validPuzzle))
  const bytes = JSON.stringify(race).length; console.log(`largest race: ${bytes} bytes, ${ms}`); assert.ok(bytes < 20000)
  assert.equal(validPuzzle({kind: 'zip', n: 5, nums: [0, '<b>'], walls: [], answer: [0, 1]}), false)
})
