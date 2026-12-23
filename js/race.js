// Puzzle race: the same puzzles on every phone, first to finish wins. This file is the
// playing surface. main.js decides when a race starts and tells the other players how it goes.
import {KINDS, ZipLine, fits, overlap, reach, shapeOf, inside, tangoSigns, tangoStart, tangoFaults, deduceTango} from './puzzles.js'
import {ICONS} from './icons.js'
import {sfx} from './sound.js'

const $ = id => document.getElementById(id)
const NS = 'http://www.w3.org/2000/svg'
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
const draw = (tag, attrs, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids); return n }
export const clock = ms => { const s = Math.max(0, ms) / 1000; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` }

/** One finger at a time, positions as fractions of the stage, fast swipes filled in. */
function drag(stage, {down, move, up}) {
  let finger = null, box, last
  const at = e => [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height]
  stage.onpointerdown = e => {
    if (finger !== null) return
    e.preventDefault()
    finger = e.pointerId
    try { stage.setPointerCapture(finger) } catch { /* pointer already gone */ }
    box = stage.getBoundingClientRect()
    down(last = at(e))
  }
  stage.onpointermove = e => {
    if (e.pointerId !== finger) return
    const p = at(e), steps = Math.max(1, Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) / 0.02))
    for (let i = 1; i <= steps; i++) move([last[0] + (p[0] - last[0]) * i / steps, last[1] + (p[1] - last[1]) * i / steps], i === steps)
    last = p
  }
  stage.onpointerup = stage.onpointercancel = e => { if (e.pointerId === finger) { finger = null; up(e.type === 'pointerup') } }
}

// ---- Zip ------------------------------------------------------------------------
function zipView(p, stage, done) {
  const n = p.n, line = new ZipLine(p), mid = c => [(c % n) * 100 + 50, Math.floor(c / n) * 100 + 50]
  const cells = Array.from({length: n * n}, (_, c) => draw('rect', {x: (c % n) * 100 + 3, y: Math.floor(c / n) * 100 + 3, width: 94, height: 94, rx: 16, class: 'z-cell'}))
  const track = draw('polyline', {class: 'z-line'}), head = draw('circle', {r: 33, class: 'z-head'})
  const walls = p.walls.map(w => {
    const [a, b] = w.split('-').map(Number), x = (b % n) * 100, y = Math.floor(b / n) * 100
    return draw('line', b - a === 1 ? {x1: x, x2: x, y1: y + 6, y2: y + 94, class: 'z-wall'} : {x1: x + 6, x2: x + 94, y1: y, y2: y, class: 'z-wall'})
  })
  const dots = p.nums.map((c, i) => draw('g', {class: 'z-dot', transform: `translate(${mid(c)})`}, draw('circle', {r: 29}), Object.assign(draw('text', {y: 12}), {textContent: i + 1})))
  stage.append(draw('svg', {viewBox: `0 0 ${n * 100} ${n * 100}`}, ...cells, ...walls, track, head, ...dots))
  let tip = null, bumped = null
  const render = () => {
    const pts = line.path.map(mid)
    if (tip) pts.push(tip)
    track.setAttribute('points', (pts.length === 1 ? [pts[0], pts[0]] : pts).join(' '))
    head.setAttribute('transform', `translate(${pts.at(-1)})`)
    const on = new Set(line.path)
    cells.forEach((r, c) => r.classList.toggle('on', on.has(c)))
    dots.forEach((d, i) => { d.classList.toggle('on', on.has(p.nums[i])); d.classList.toggle('next', i === line.due) })
  }
  const cellAt = ([x, y]) => (x < 0 || y < 0 || x >= 1 || y >= 1 ? null : Math.floor(y * n) * n + Math.floor(x * n))
  const changed = was => { // a rising note as the line grows, a brighter one on each number
    const k = line.path.length
    if (k > was && p.nums.includes(line.end)) sfx.reach(line.due)
    else sfx.step(k)
    bumped = null
  }
  const follow = (pt, show) => {
    if (line.solved) return
    const [px, py] = [pt[0] * n, pt[1] * n], cell = cellAt(pt), [ex, ey] = mid(line.end).map(v => v / 100)
    // Count a square only once the finger is properly in it, so shaving a corner is harmless.
    if (cell !== null && cell !== line.end && Math.abs(px % 1 - 0.5) < 0.4 && Math.abs(py % 1 - 0.5) < 0.4) {
      const was = line.path.length
      if (line.go(cell, Math.abs(px - ex) - Math.abs(py - ey))) {
        changed(was)
        if (line.solved) return finish() // the last square can fill part-way through a fast swipe
      }
      else if (bumped !== cell && !line.path.includes(cell)) { bumped = cell; sfx.bump() }
    }
    if (!show) return
    // Between squares the line stretches towards the finger, if it's allowed to go that way.
    const [mx, my] = mid(line.end), dx = px * 100 - mx, dy = py * 100 - my, wide = Math.abs(dx) > Math.abs(dy)
    const to = wide ? line.end + Math.sign(dx) : line.end + Math.sign(dy) * n, reach = Math.min(48, Math.abs(wide ? dx : dy))
    tip = line.can(to) && reach > 4 ? (wide ? [mx + Math.sign(dx) * reach, my] : [mx, my + Math.sign(dy) * reach]) : null
    render()
  }
  const finish = () => { tip = null; render(); done() }
  drag(stage, {
    down(pt) {
      if (line.solved) return
      const cell = cellAt(pt), was = line.path.length
      if (cell !== null && line.cut(cell)) changed(was)
      follow(pt, true)
    },
    move: follow,
    up() { tip = null; render() }
  })
  render()
  return {
    get part() { return line.path.length / (n * n) },
    hint() { line.hint(); sfx.reach(line.due); render(); if (line.solved) finish() },
    clear() { line.path.length = 1; sfx.bump(); render() }
  }
}

// ---- Patches --------------------------------------------------------------------
function patchesView(p, stage, done) {
  const n = p.n, placed = new Map() // clue index -> {patch, node}
  const pct = v => `${(v * 100) / n}%`
  const fit = (node, [r, c, h, w]) => { Object.assign(node.style, {left: pct(c), top: pct(r), width: pct(w), height: pct(h)}); return node }
  const under = el('div', {className: 'q-grid'}, ...Array.from({length: n * n}, () => el('i')))
  under.style.setProperty('--n', n)
  const layer = el('div', {className: 'q-layer'}), ghost = el('div', {className: 'q-ghost', hidden: true}, el('b'))
  const badges = p.clues.map(q => fit(el('div', {className: 'q-clue'}, el('span', {className: 'q-' + q.s, textContent: q.a || '?'})), [Math.floor(q.c / n), q.c % n, 1, 1]))
  stage.append(under, layer, ...badges, ghost)
  let from = null, now = null, moved = false, won = false
  const cellAt = ([x, y]) => [y, x].map(v => Math.max(0, Math.min(n - 1, Math.floor(v * n))))
  const lift = i => { const node = placed.get(i).node; placed.delete(i); badges[i].classList.remove('on'); node.classList.add('out'); setTimeout(() => node.remove(), 180) }
  const place = (patch, i) => {
    for (const [k, v] of [...placed]) if (k === i || overlap(v.patch, patch)) lift(k)
    const node = fit(el('div', {className: `q-patch c${i % 8}`}), patch)
    layer.append(node)
    placed.set(i, {patch, node})
    badges[i].classList.add('on')
    const area = [...placed.values()].reduce((s, v) => s + v.patch[2] * v.patch[3], 0)
    if (area === n * n) { won = true; done() }
  }
  const update = pt => {
    const to = cellAt(pt), next = reach(from, to, p, new Map([...placed].map(([i, v]) => [i, v.patch])))
    if (String(to) !== String(from)) moved = true // even if blocked straight away, it isn't a tap
    if (now && String(next) === String(now)) return
    now = next
    ghost.hidden = false
    fit(ghost, now)
    const good = fits(now, p) >= 0
    ghost.classList.toggle('good', good)
    ghost.firstChild.textContent = now[2] * now[3]
    if (moved) (good ? sfx.snap : sfx.step)(now[2] * now[3])
  }
  drag(stage, {
    down(pt) { if (won) return; from = cellAt(pt); now = null; moved = false; update(pt) },
    move(pt, show) { if (from && show) update(pt) },
    up(ok) {
      if (!from) return
      const cell = from[0] * n + from[1], hit = [...placed].find(([, v]) => inside(v.patch, cell, n)), i = fits(now, p)
      from = null
      ghost.hidden = true
      if (!ok) return
      if (!moved) { if (hit) { lift(hit[0]); sfx.bump() } return } // a tap takes a patch off
      if (i >= 0) { place(now, i); if (!won) sfx.place() } else {
        const miss = fit(el('div', {className: 'q-miss'}), now)
        layer.append(miss)
        setTimeout(() => miss.remove(), 260)
        sfx.bump()
      }
    }
  })
  return {
    get part() { return [...placed.values()].reduce((s, v) => s + v.patch[2] * v.patch[3], 0) / (n * n) },
    hint() {
      const right = p.answer.map(a => [a, fits(a, p)]).filter(([a, i]) => String(placed.get(i)?.patch) !== String(a))
      if (right.length) { sfx.place(); place(...right[0]) }
    },
    clear() { for (const i of [...placed.keys()]) lift(i); sfx.bump() }
  }
}

// ---- Tango ----------------------------------------------------------------------
function tangoView(p, stage, done) {
  const n = p.n, signs = tangoSigns(p), grid = tangoStart(p), fixed = new Set(p.given)
  const cells = grid.map((_, c) => draw('g', {class: 't-cell', transform: `translate(${(c % n) * 100 + 50} ${Math.floor(c / n) * 100 + 50})`},
    draw('rect', {x: -47, y: -47, width: 94, height: 94, rx: 16}),
    draw('g', {class: 't-sun'}, draw('circle', {r: 19}), draw('path', {d: 'M0-28v-6M0 28v6M-28 0h-6M28 0h6M-20-20l-4-4M20 20l4 4M-20 20l-4 4M20-20l4-4'})),
    draw('path', {class: 't-moon', d: 'M10-29A30 30 0 1 0 29 13A25 25 0 0 1 10-29z'})))
  const marks = signs.map(([a, b, same]) => draw('g', {class: 't-sign', transform: `translate(${b - a === 1 ? (b % n) * 100 : (a % n) * 100 + 50} ${b - a === 1 ? Math.floor(a / n) * 100 + 50 : Math.floor(b / n) * 100})`},
    draw('circle', {r: 17}), draw('path', {d: same ? 'M-7-4.5H7M-7 4.5H7' : 'M-6-6L6 6M6-6L-6 6'})))
  stage.append(draw('svg', {viewBox: `0 0 ${n * 100} ${n * 100}`}, ...cells, ...marks))
  let brush = null, last = null, won = false, warn = null
  const render = () => {
    cells.forEach((g, c) => { g.classList.toggle('sun', grid[c] === 0); g.classList.toggle('moon', grid[c] === 1); g.classList.toggle('fixed', fixed.has(c)) })
    const bad = tangoFaults(n, grid, signs), show = () => cells.forEach((g, c) => g.classList.toggle('bad', bad.has(c)))
    clearTimeout(warn)
    cells.forEach((g, c) => { if (!bad.has(c)) g.classList.remove('bad') })
    if (bad.size) warn = setTimeout(show, 600) // time to tap again for a moon before anything is called wrong
    else if (!grid.includes(-1) && !won) { won = true; done() }
  }
  const set = (c, v) => { grid[c] = v; sfx.step(v < 0 ? 1 : v ? 4 : 8); render() }
  const cellAt = ([x, y], edge) => {
    const px = x * n, py = y * n
    if (px < 0 || py < 0 || px >= n || py >= n || Math.abs(px % 1 - 0.5) > edge || Math.abs(py % 1 - 0.5) > edge) return null
    return Math.floor(py) * n + Math.floor(px)
  }
  drag(stage, {
    down(pt) {
      const c = cellAt(pt, 0.5)
      brush = null
      if (won || c === null) return
      if (fixed.has(c)) return sfx.bump()
      last = c
      brush = grid[c] === 1 ? -1 : grid[c] + 1
      set(c, brush)
    },
    // Sliding on paints the same thing: into empty squares, or rubbing out if that's what the tap did.
    move(pt) {
      const c = brush === null || won ? null : cellAt(pt, 0.34)
      if (c === null || c === last) return
      last = c
      if (!fixed.has(c) && (brush < 0 ? grid[c] >= 0 : grid[c] < 0)) set(c, brush)
    },
    up() { brush = null }
  })
  render()
  return {
    get part() { return (grid.filter(v => v >= 0).length - p.given.length) / (n * n - p.given.length) },
    hint() { // put a mistake right, or else fill in the next square that can be worked out
      const wrong = grid.findIndex((v, c) => v >= 0 && v !== +p.answer[c]), next = deduceTango(n, grid, signs, true)
      const c = wrong >= 0 ? wrong : grid.findIndex((v, i) => v < 0 && next[i] >= 0)
      if (c < 0) return
      grid[c] = +p.answer[c]
      fixed.add(c)
      sfx.place()
      render()
    },
    clear() { grid.forEach((_, c) => { if (!fixed.has(c)) grid[c] = -1 }); sfx.bump(); render() }
  }
}

// ---- Anagram --------------------------------------------------------------------
function anagramView(p, stage, done, {words}) {
  const N = 9, letters = [...p.letters]
  let picked = [], fixed = 0, won = false
  let tray = letters.map((_, i) => i) // which spot in the 3x3 block each letter sits in
  const slots = letters.map((_, i) => { const s = el('i', {className: 'a-slot'}); s.style.left = `${i * 100 / N}%`; return s })
  const tiles = letters.map((l, i) => {
    const t = el('button', {className: 'a-tile', textContent: l})
    t.onpointerdown = e => { e.preventDefault(); tap(i) }
    return t
  })
  stage.append(...slots, ...tiles)
  const render = () => tiles.forEach((t, i) => {
    const k = picked.indexOf(i), spot = tray[i]
    t.classList.toggle('up', k >= 0)
    t.classList.toggle('fixed', k >= 0 && k < fixed)
    // Tiles are a third of the block wide, and shrink to a ninth to sit in the word.
    t.style.transform = k >= 0
      ? `translate(${(k / N) * 300 - 33.3}%, -27.3%) scale(.31)`
      : `translate(${(spot % 3) * 84 + 16}%, ${Math.floor(spot / 3) * 82 + 40}%) scale(.78)`
  })
  const check = () => {
    if (picked.length < N) return
    const word = picked.map(i => letters[i]).join('')
    if (word === p.answer || words.has(word)) { won = true; done(); return }
    stage.classList.add('wrong')
    sfx.bump()
    setTimeout(() => stage.classList.remove('wrong'), 400)
  }
  const tap = i => {
    if (won) return
    const k = picked.indexOf(i)
    if (k >= 0 && k < fixed) return sfx.bump()
    if (k >= 0) { picked.splice(k, 1); sfx.step(2) } else { picked.push(i); sfx.step(picked.length * 2) }
    render()
    check()
  }
  render()
  return {
    get part() { return Math.min(picked.length / N, 0.9) },
    hint() {
      fixed = Math.min(N, fixed + 2)
      const free = letters.map((_, i) => i), next = []
      for (const ch of p.answer.slice(0, fixed)) next.push(free.splice(free.findIndex(i => letters[i] === ch), 1)[0])
      picked = next
      sfx.reach(fixed)
      render()
      check()
    },
    clear() { picked = picked.slice(0, fixed); sfx.bump(); render() },
    shuffle() {
      const spots = tray.map((_, i) => i)
      for (let i = N - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]] }
      tray = spots
      sfx.place()
      render()
    },
    key(k) {
      if (k === 'Backspace') { if (picked.length > fixed) { picked.pop(); sfx.step(2); render() } return }
      const i = letters.findIndex((l, j) => l === k.toLowerCase() && !picked.includes(j))
      if (i >= 0) tap(i)
    }
  }
}

const VIEWS = {zip: zipView, patches: patchesView, tango: tangoView, anagram: anagramView}
const COUNTDOWN = [3, 2, 1]

/** race: {puzzles, startsAt, hintMs}. on: {progress(), finish()}. Returns the live state. */
export function runRace(race, words, on) {
  const {puzzles, startsAt, hintMs} = race
  const state = {done: puzzles.map(() => false), splits: puzzles.map(() => 0), penalty: 0, time: null, get part() { return views[at]?.part ?? 0 }}
  const stages = puzzles.map(p => el('div', {className: `stage ${p.kind}`, hidden: true})), views = []
  let at = 0, since = startsAt, told = 0, beat = null, stopped = false
  $('stages').replaceChildren(...stages)
  puzzles.forEach((p, i) => { views[i] = VIEWS[p.kind](p, stages[i], () => solved(i), {words}) })
  const tabs = puzzles.map((p, i) => el('button', {className: 'tab', innerHTML: ICONS[p.kind], ariaLabel: `Puzzle ${i + 1}, ${KINDS[p.kind].name}`, onclick: () => { if (live() && !state.done[i]) go(i) }}))
  $('tabs').replaceChildren(...tabs)
  $('tabs').classList.toggle('many', tabs.length > 10)

  const live = () => !stopped && state.time === null && Date.now() >= startsAt
  const total = () => Date.now() - startsAt + state.penalty
  function go(i) {
    const now = Math.max(Date.now(), startsAt)
    state.splits[at] += now - since
    since = now
    at = i
    stages.forEach((s, k) => { s.hidden = k !== i })
    tabs.forEach((t, k) => { t.classList.toggle('now', k === i); t.classList.toggle('done', state.done[k]) })
    const p = puzzles[i]
    $('puzzle-name').textContent = KINDS[p.kind].name
    $('puzzle-about').textContent = KINDS[p.kind].about
    $('mix').hidden = p.kind !== 'anagram'
  }
  function solved(i) {
    state.done[i] = true
    stages[i].classList.add('won')
    const left = state.done.indexOf(false)
    if (left < 0) {
      state.splits[i] += Date.now() - since
      state.time = total()
      clearInterval(beat)
      paint()
      tabs[i].classList.add('done')
      sfx.win()
      setTimeout(() => { if (!stopped) on.finish() }, 900)
      return
    }
    sfx.power()
    on.progress()
    const next = state.done.findIndex((d, k) => !d && k > i)
    setTimeout(() => { if (!stopped && at === i) go(next < 0 ? left : next) }, 750)
  }
  const paint = () => { $('race-time').textContent = clock(state.time ?? Math.max(0, total())) }
  let second = null
  function tick() {
    const ms = Date.now() - startsAt
    if (ms < 0) {
      const s = Math.ceil(-ms / 1000)
      if (s !== second && COUNTDOWN.includes(s)) { $('ready').querySelector('em').textContent = s; sfx.count(false) }
      second = s
      return
    }
    if (!$('ready').hidden) { $('ready').hidden = true; sfx.count(true) }
    paint()
    if (Date.now() - told > 1200) { told = Date.now(); on.progress() }
  }
  $('ready').hidden = false
  $('ready').querySelector('em').textContent = ''
  $('hint').hidden = hintMs === null
  $('hint').textContent = hintMs ? `Hint +${hintMs / 1000}s` : 'Hint'
  $('hint').onclick = () => {
    if (!live() || state.done[at]) return
    state.penalty += hintMs
    views[at].hint()
    paint()
  }
  $('clear').onclick = () => { if (live() && !state.done[at]) views[at].clear() }
  $('mix').onclick = () => { if (live() && !state.done[at]) views[at].shuffle?.() }
  state.key = e => {
    if (!live() || !views[at].key || state.done[at] || !/^([a-z]|Backspace)$/i.test(e.key)) return
    e.preventDefault()
    views[at].key(e.key)
  }
  state.stop = () => { stopped = true; clearInterval(beat) }
  go(0)
  since = startsAt
  tick()
  beat = setInterval(tick, 100)
  return state
}
