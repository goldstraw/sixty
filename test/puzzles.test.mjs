import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeZip, solveZip, ZipLine, makePatches, solvePatches, fits, overlap, reach, makeRace, validPuzzle, SIZES, makeTango, makeThemedTango, tangoNeeds, farSteps, tangoSigns, tangoStart, tangoFaults, deduceTango, makeUnzip, makeSumbreak, solveSumbreak, readBoard, merged, nextTo, Sumbreak, UnzipLine, UNZIP_LETTERS} from '../js/puzzles.js'
const read = f => readFileSync(new URL(`../data/${f}.txt`, import.meta.url), 'utf8').split('\n'), unzip = read('unzip'), sumbreak = read('sumbreak').filter(Boolean)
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
test('patches: dragging too far stops at whatever is in the way', () => {
  for (const size of Object.keys(SIZES)) for (let k = 0; k < 20; k++) {
    const p = makePatches(size)
    p.answer.forEach((a, j) => {
      const placed = new Map(p.answer.filter((_, i) => i !== j).map(b => [fits(b, p), b])), [r, c, h, w] = a
      for (let y = r + h - 1; y < p.n; y++) for (let x = c + w - 1; x < p.n; x++) assert.deepEqual(reach([r, c], [y, x], p, placed), a)
      for (let y = 0; y <= r; y++) for (let x = 0; x <= c; x++) assert.deepEqual(reach([r + h - 1, c + w - 1], [y, x], p, placed), a)
    })
  }
  const p = {n: 5, clues: [{c: 0, a: 3, s: 'wide'}, {c: 3, a: 0, s: 'tall'}, {c: 20, a: 0, s: 'wide'}]}
  assert.deepEqual(reach([0, 0], [0, 4], p), [0, 0, 1, 3])                               // another clue
  assert.deepEqual(reach([0, 0], [1, 2], p), [0, 0, 2, 3])                               // nothing in the way, so left alone
  const over = new Map([[1, [0, 2, 2, 2]]])
  assert.deepEqual(reach([0, 0], [0, 2], p, over), [0, 0, 1, 3])                         // only fits by replacing a patch
  assert.deepEqual(reach([4, 0], [4, 4], p, new Map([[1, [0, 3, 5, 1]]])), [4, 0, 1, 3]) // a placed patch
  // Two columns, top row taken: bottom left to top right gives the 3x2 block underneath
  const q = {n: 4, clues: [{c: 0, a: 2, s: 'wide'}, {c: 8, a: 6, s: 'tall'}]}
  assert.deepEqual(reach([3, 0], [0, 1], q, new Map([[0, [0, 0, 1, 2]]])), [1, 0, 3, 2])
  assert.deepEqual(reach([0, 3], [3, 3], p, over), [0, 3, 4, 1])                         // redrawing a patch
})
/** Counts answers by trying everything, sharing no code with the puzzle maker. */
function countTango({n, given, answer, signs}) {
  const g = [], half = n / 2, pair = signs.map(s => s.split('-').map(Number)); let found = 0
  const ok = c => {
    const r = Math.floor(c / n), x = c % n, row = g.slice(r * n, c + 1), col = []; for (let y = 0; y <= r; y++) col.push(g[y * n + x])
    return [row, col].every(l => l.filter(v => v === g[c]).length <= half && !(l.length > 2 && l.at(-1) === l.at(-2) && l.at(-1) === l.at(-3)))
      && pair.every(([a, b]) => b !== c || (g[a] === g[b]) === (answer[a] === answer[b]))
  }
  const go = c => { if (c === n * n) { found++; return } for (const v of [0, 1]) { if (given.includes(c) && +answer[c] !== v) continue; g[c] = v; if (ok(c)) go(c + 1); g.length = c } }
  go(0); return found
}
for (const size of Object.keys(SIZES)) test(`${size} tangos follow the rules and have one answer, found without guessing`, () => {
  const [list, ms] = timed(40, () => makeTango(size))
  for (const p of list) {
    assert.ok(validPuzzle(p))
    assert.equal(countTango(p), 1)
    const signs = tangoSigns(p), grid = [...p.answer].map(Number)
    assert.equal(tangoFaults(p.n, grid, signs).size, 0)
    assert.deepEqual(deduceTango(p.n, tangoStart(p), signs), grid)
    grid[0] = 1 - grid[0]; assert.ok(tangoFaults(p.n, grid, signs).has(0))
  }
  console.log(`tango ${size}: ${median(list.map(p => p.given.length))} given, most ${Math.max(...list.map(p => p.given.length))}, ${ms}`)
})
for (const size of Object.keys(SIZES)) test(`${size} race tangos are themed, fair and have one answer`, () => {
  const [list, ms] = timed(size === 'large' ? 25 : 60, () => makeThemedTango(size)), needs = {}
  for (const p of list) {
    const signs = tangoSigns(p), need = tangoNeeds(p.n, tangoStart(p), signs), m = p.n - 1
    assert.ok(validPuzzle(p)); assert.equal(countTango(p), 1); assert.ok(need)
    needs[need] = (needs[need] ?? 0) + 1
    assert.ok(signs.every(([a, b]) => !p.given.includes(a) && !p.given.includes(b)), 'a sign touches a given square')
    const same = turn => {
      const go = c => { const [r, x] = turn(Math.floor(c / p.n), c % p.n); return r * p.n + x }
      return p.given.every(c => p.given.includes(go(c))) && signs.every(([a, b]) => p.signs.includes([go(a), go(b)].sort((x, y) => x - y).join('-')))
    }
    assert.ok([(r, c) => [m - r, m - c], (r, c) => [r, m - c], (r, c) => [m - r, c], (r, c) => [c, r], (r, c) => [m - c, m - r]].some(same), 'no symmetry')
  }
  console.log(`themed tango ${size}: ${ms}, hardest step ${JSON.stringify(needs)}`)
})
test('themed tango: two far-off steps are allowed, others are not', () => {
  const board = marks => { const g = Array(36).fill(-1); for (const [c, v] of marks) g[c] = v; return g }
  assert.deepEqual([...farSteps(6, board([[5, 0]]), [[0, 1, true]])], [[0, 1], [1, 1]])                       // ?=_ _ _ _ S
  assert.deepEqual([...farSteps(6, board([[0, 0]]), [[2, 3, true], [4, 5, false]])].sort((a, b) => a[0] - b[0]), [[1, 0], [2, 1], [3, 1]]) // S ? _=_ _x_
  assert.equal(farSteps(6, board([[0, 0]]), [[3, 4, true]]).size, 0)                                            // S ? _ _=_ _ is true, but too deep
  // A LinkedIn board that needs one of them: Tango 815, 31 December 2026
  const real = {n: 6, given: [1, 2, 15, 16, 19, 20, 33, 34], signs: ['0-6', '12-18', '17-23', '29-35'], answer: '010011100101011010011001100110101100'}
  assert.equal(tangoNeeds(6, tangoStart(real), tangoSigns(real)), 'far')
})
for (const size of Object.keys(SIZES)) test(`${size} unzips have one word and one line`, () => {
  const [list, ms] = timed(40, () => makeUnzip(size, unzip))
  for (const p of list) { assert.ok(validPuzzle(p)); assert.equal(p.word.length, UNZIP_LETTERS[size]); assert.deepEqual(solveZip(p, 1, 3e6)[0].length, p.n ** 2) }
  const one = list.filter(p => p.unique).length
  console.log(`unzip ${size}: ${one}/40 unique, ${median(list.map(p => p.walls.length))} walls, ${ms}, such as ${list.slice(0, 5).map(p => p.word)}`)
  assert.ok(one >= 34)
})
test('unzip line: starts anywhere, takes letters in any order, only counts when full and spelled', () => {
  for (let k = 0; k < 40; k++) {
    const p = makeUnzip('medium', unzip), z = new UnzipLine(p), [first, ...rest] = p.answer
    assert.equal(z.go(first), false); assert.equal(z.start(p.answer.find(c => !p.nums.includes(c))), false)
    assert.ok(z.start(first)); assert.equal(z.next, -1)
    for (const c of rest) { assert.ok(!z.solved); assert.ok(z.go(c)) }
    assert.ok(z.solved); assert.equal(z.spelled, p.word)
    z.path = [...p.answer].reverse(); assert.ok(z.solved) // same line drawn from the other end
    const order = z.order; z.order = new Map(p.nums.map((c, i) => [c, (i + 3) % p.nums.length])); assert.ok(z.full && !z.solved); z.order = order // a full board that spells nonsense
    const far = p.nums.filter(c => c !== first); z.path = [first]; const other = far.find(c => !z.can(c)); assert.ok(z.start(other)); z.path = [first, rest[0]]; assert.equal(z.start(other), false)
    const h = new UnzipLine(p); for (let i = 0; i < 40 && !h.solved; i++) h.hint(); assert.ok(h.solved)
  }
})
test('unzip words have no repeated letters and no other anagram', () => {
  const key = w => [...w].sort().join(''), uses = new Map()
  for (const w of read('words')) uses.set(key(w), (uses.get(key(w)) ?? 0) + 1)
  for (const w of unzip) { assert.equal(new Set(w).size, w.length); assert.equal(uses.get(key(w)), 1) }
})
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
test('sumbreak boards can all be won, and never on a special tile', () => {
  assert.equal(new Set(sumbreak).size, sumbreak.length)
  for (const line of sumbreak) {
    const p = readBoard(line), game = new Sumbreak(p), way = solveSumbreak(p)
    assert.ok(validPuzzle(p), line)
    for (const [i, [from, onto]] of way.entries()) {
      if (i === way.length - 1) assert.ok(game.cells[from] > 0 && game.cells[onto] > 0, line)
      assert.ok(game.go(from, onto))
    }
    assert.ok(game.solved)
  }
  for (const size of Object.keys(SIZES)) for (let k = 0; k < 40; k++) assert.ok(validPuzzle(makeSumbreak(size, sumbreak)), 'turned or mirrored')
})
test('sumbreak: what merges, undo, and hints from anywhere', () => {
  assert.deepEqual([[4, 4], [4, 2], [5, -2], [-102, 5], [-104, 3], [-2, -102], [0, 4]].map(([a, b]) => merged(a, b)), [8, 0, 7, 10, 12, 0, 0])
  for (const size of Object.keys(SIZES)) for (let k = 0; k < 15; k++) {
    const p = makeSumbreak(size, sumbreak), game = new Sumbreak(p)
    for (;;) { // merge at random until there's nothing left to do
      const open = game.cells.flatMap((_, c) => nextTo(c, p.w, p.h).filter(d => game.can(c, d)).map(d => [c, d]))
      if (!open.length) break
      game.go(...open[Math.floor(Math.random() * open.length)])
    }
    assert.ok(game.solved || game.stuck)
    for (let i = 0; i < 40 && !game.solved; i++) game.hint()
    assert.ok(game.solved)
    while (game.undo());
    assert.deepEqual(game.cells, p.cells)
  }
  const bad = {kind: 'sumbreak', w: 3, h: 3}
  for (const cells of [[1, 2, 4, 8, 16, 32, 64, 128, 256], [1, 1], Array(9).fill('<b>'), [1, 1, -5, 0, 0, 0, 0, 0, 0]]) assert.equal(validPuzzle({...bad, cells}), false)
})
test('sumbreak: rewinding a tile takes back its last merge and all since', () => {
  const game = new Sumbreak({w: 3, h: 2, cells: [1, 1, 2, 4, 4, 8]})
  assert.ok(game.go(0, 1) && game.go(3, 4) && game.go(1, 2))
  assert.deepEqual(game.rewind(5), [], 'never merged')
  assert.equal(game.past.length, 3)
  assert.deepEqual(game.rewind(4).map(m => m.slice(0, 2)), [[1, 2], [3, 4]])
  assert.deepEqual(game.cells, [0, 2, 2, 4, 4, 8])
  game.rewind(1)
  assert.deepEqual(game.cells, game.p.cells)
})
test('a race has exactly what was asked for, small enough to send', () => {
  const counts = {zip: 5, patches: 5, tango: 5, unzip: 5, sumbreak: 5}, [[race], ms] = timed(1, () => makeRace({counts, size: 'large', unzip, sumbreak}))
  for (const k in counts) assert.equal(race.filter(p => p.kind === k).length, 5)
  assert.ok(race.every(validPuzzle))
  const bytes = JSON.stringify(race).length; console.log(`largest race: ${bytes} bytes, ${ms}`); assert.ok(bytes < 20000)
  assert.equal(validPuzzle({kind: 'zip', n: 5, nums: [0, '<b>'], walls: [], answer: [0, 1]}), false)
})
