// The Tango trainer: quick drills that adapt to you, a puzzle with a coach watching, and the
// report after a solo race. What to practise is decided in coach.js.
import {SKILLS, ORDER, proofs, easiest, review, caption, restore, strength, grade, record, missed, parFor, pickSkill, position, practicePuzzle} from './coach.js'
import {tangoSigns, tangoStart} from './puzzles.js'
import {tangoBoard} from './tango-board.js'
import {sfx} from './sound.js'

const KEY = 'sixty-tango', DRILLS = 16
const $ = id => document.getElementById(id)
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
const secs = ms => `${(ms / 1000).toFixed(1)}s`
const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
function load() { try { return restore(JSON.parse(localStorage.getItem(KEY))) } catch { return restore(null) } }
const save = store => { try { localStorage.setItem(KEY, JSON.stringify(store)) } catch { /* private tab: lasts until it's closed */ } }
let store = load(), timers = [], back = () => {}
const later = (f, ms) => { timers.push(setTimeout(f, ms)) }
const hush = () => { timers.forEach(clearTimeout); timers = [] }
export const stopTrainer = hush

const body = (...kids) => { hush(); $('train-body').replaceChildren(...kids); scrollTo(0, 0) }
const big = (text, onclick, quiet) => el('button', {className: 'big' + (quiet ? ' quiet' : ''), textContent: text, onclick})
const meter = s => { const i = el('i'); i.style.width = `${Math.round(strength(store, s) * 100)}%`; return el('span', {className: 'meter' + (grade(store, s) === 'Cracked' ? ' full' : '')}, i) }

export function openTrainer(goBack, focus) {
  back = goBack
  store = load()
  if (focus) session(focus); else menu()
}
function menu() {
  $('train-count').textContent = ''
  const costly = ORDER.filter(s => store.skills[s].missed >= 1).sort((a, b) => store.skills[b].missed - store.skills[a].missed)[0]
  const games = store.games.filter(g => g.size === 6).map(g => g.ms), mean = a => a.reduce((x, y) => x + y, 0) / a.length
  body(el('h2', {textContent: 'Tango trainer'}),
    el('p', {className: 'train-lede', textContent: costly ? `${SKILLS[costly].name} have been costing you time, so you’ll see more of those.`
      : 'Four patterns fill almost every square. Learn to see them without thinking, then learn the few tricks for when you’re stuck.'}),
    big('Start training', () => session()), big('Play with a coach', coached, true),
    el('div', {className: 'skills'}, ...ORDER.map(s => el('button', {onclick: () => session(s)}, el('b', {textContent: SKILLS[s].name}), el('span', {textContent: grade(store, s)}), meter(s)))),
    el('p', {className: 'train-lede', textContent: games.length ? `Medium Tango alone: best ${clock(Math.min(...games))}, ${games.length > 1 ? `last ${Math.min(5, games.length)} average ${clock(mean(games.slice(-5)))}` : 'one played'}.` : 'Tap a pattern to work on that one. Solo races also feed in here.'}))
}

/** A board that takes taps the way the race does: once for a sun, twice for a moon. A sun
    is judged only once it's clear no second tap is coming, so going for a moon never scores as
    a sun. `judge` gets the moment of the tap, so that pause isn't counted against you. */
function playBoard(n, signs, grid, judge) {
  const board = tangoBoard(n, signs), start = [...grid], box = el('div', {className: 'train-board tango'}, board.svg)
  let wait = null, live = true
  const paint = () => board.paint(grid, c => start[c] >= 0)
  box.onpointerdown = e => {
    if (!live) return
    e.preventDefault()
    const r = box.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * n), y = Math.floor((e.clientY - r.top) / r.height * n), c = y * n + x
    if (x < 0 || y < 0 || x >= n || y >= n) return
    if (start[c] >= 0) return sfx.bump()
    if (wait && wait.c !== c) { const w = wait; settle(); if (!live) return }
    clearTimeout(wait?.id)
    wait = null
    grid[c] = grid[c] === 1 ? -1 : grid[c] + 1
    sfx.step(grid[c] < 0 ? 1 : grid[c] ? 4 : 8)
    paint()
    if (grid[c] < 0) return
    if (grid[c] === 1) return judge(c, 1, performance.now())
    wait = {c, at: performance.now(), id: setTimeout(settle, 380)}
    timers.push(wait.id)
  }
  const settle = () => { const w = wait; clearTimeout(w.id); wait = null; if (live && grid[w.c] >= 0) judge(w.c, grid[w.c], w.at) }
  paint()
  return {box, board, paint, lock(c) { start[c] = grid[c]; paint() }, clear(c) { grid[c] = -1; paint() }, stop() { live = false }}
}
const showStep = (b, step, grid) => { grid[step.c] = step.v; b.paint(); b.board.light(step.line, step.from, step.c) }

// ---- drills ---------------------------------------------------------------------
function session(focus) {
  const before = Object.fromEntries(ORDER.map(s => [s, strength(store, s)])), due = new Map(), log = []
  let turn = 0, last = null
  const next = () => {
    if (turn >= DRILLS) return finish()
    const skill = pickSkill(store, {turn, last, due, focus}), item = position(skill)
    due.delete(skill)
    last = skill
    if (!item) return finish() // can't happen in practice
    if (store.skills[skill].seen) drill(skill, item); else lesson(skill, item)
  }
  const lesson = (skill, item) => {
    store.skills[skill].seen = true
    save(store)
    $('train-count').textContent = 'New pattern'
    const grid = [...item.grid], b = playBoard(item.n, item.signs, grid, () => {})
    b.stop()
    showStep(b, item.step, grid)
    body(el('h2', {textContent: SKILLS[skill].name}), el('p', {className: 'train-ask', textContent: SKILLS[skill].tip}), b.box,
      el('p', {className: 'train-say', textContent: item.step.why}), big('Got it', () => drill(skill, position(skill))))
  }
  const drill = (skill, item) => {
    const hunt = store.skills[skill].hunt, {found, step} = item, grid = [...item.grid], par = parFor(skill, hunt)
    $('train-count').textContent = `${turn + 1} of ${DRILLS}`
    const say = el('p', {className: 'train-say'}), go = el('div', {className: 'train-go'}), t0 = performance.now()
    let over = false
    const end = (s, ok, ms) => { over = true; hush(); b.stop(); record(store, s, ok, ms); save(store); log.push({skill: s, ok, ms}); turn++ }
    const fail = (text, show) => {
      end(show.skill, false, performance.now() - t0)
      due.set(show.skill, turn + 2)
      item.grid.forEach((v, c) => { grid[c] = v })
      showStep(b, show, grid)
      sfx.bad()
      say.textContent = `${text} ${show.why}`
      go.replaceChildren(big('Next', next))
    }
    const judge = (c, v, at) => {
      const proof = found.get(c)
      if (over) return
      if (!hunt && !step.line.includes(c)) { b.clear(c); say.textContent = 'Stay in the bright line.'; return }
      if (proof?.v === v) {
        const ms = at - t0, slow = ms > par * 2.5
        end(proof.skill, true, ms)
        b.board.light(proof.line, proof.from, c)
        b.box.classList.add('right')
        sfx.place()
        say.textContent = slow ? `${secs(ms)}. ${proof.why}` : `${secs(ms)} ${ms <= par ? 'Fast!' : 'Good.'}`
        if (slow) go.replaceChildren(big('Next', next)); else later(next, 700)
        return
      }
      fail(proof ? 'Not quite.' : 'Nothing proves that square yet, so it’s a guess.', proof ?? step)
    }
    const b = playBoard(item.n, item.signs, grid, judge)
    if (!hunt) b.board.light(step.line)
    go.append(el('button', {className: 'small', textContent: 'Show me', onclick: () => { if (!over) fail('', step) }}))
    body(el('h2', {textContent: hunt ? 'Find one you can prove' : 'Fill the bright line'}), el('p', {className: 'train-ask', textContent: 'One square is enough. No guessing.'}), b.box, say, go)
    later(() => { if (!over) say.textContent = `Look for ${SKILLS[skill].look}.` }, Math.max(6000, par * 2))
    if (hunt) later(() => { if (!over) b.board.light(step.line) }, Math.max(11000, par * 3))
  }
  const finish = () => {
    $('train-count').textContent = 'Done'
    const met = ORDER.filter(s => log.some(x => x.skill === s)), right = log.filter(x => x.ok).length
    const up = met.map(s => [s, strength(store, s) - before[s]]).sort((a, b) => b[1] - a[1])[0], weak = met.toSorted((a, b) => strength(store, a) - strength(store, b))[0]
    sfx.win()
    body(el('h2', {textContent: `${right} of ${log.length} right`}),
      el('p', {className: 'train-lede', textContent: [up?.[1] > 0.05 ? `Biggest gain: ${SKILLS[up[0]].name}.` : '', weak ? `Work on next: ${SKILLS[weak].name}. ${SKILLS[weak].tip}` : ''].join(' ').trim()}),
      el('div', {className: 'skills'}, ...met.map(s => {
        const ok = log.filter(x => x.skill === s && x.ok).map(x => x.ms).sort((a, b) => a - b), all = log.filter(x => x.skill === s).length
        return el('div', {}, el('b', {textContent: SKILLS[s].name}), el('span', {textContent: `${ok.length}/${all}${ok.length ? `, ${secs(ok[ok.length >> 1])}` : ''}`}), meter(s))
      })), big('Go again', () => session(focus)), big('Play with a coach', coached, true), el('button', {className: 'text', textContent: 'All patterns', onclick: menu}))
  }
  next()
}

// ---- a puzzle with a coach --------------------------------------------------------
function coached() {
  const p = practicePuzzle(store), signs = tangoSigns(p), grid = tangoStart(p), t0 = performance.now(), needed = []
  const say = el('p', {className: 'train-say', textContent: 'After each square, check its row and column first. That’s where the next one usually is.'})
  $('train-count').textContent = 'With a coach'
  let found = proofs(p.n, grid, signs), nudged = false
  const help = skill => { if (!nudged) { nudged = true; needed.push(skill); missed(store, skill); save(store) } }
  const watch = () => { // the longer you're stuck, the more it tells you
    hush()
    const step = easiest(found)
    nudged = false
    later(() => { help(step.skill); say.textContent = `Look for ${SKILLS[step.skill].look}.` }, 7000)
    later(() => b.board.light(step.line, step.from), 13000)
    later(() => { b.board.light(step.line, step.from, step.c); say.textContent = step.why }, 20000)
  }
  const judge = (c, v) => {
    const proof = found.get(c)
    if (proof?.v === v) {
      b.lock(c)
      b.board.light()
      sfx.place()
      found = proofs(p.n, grid, signs)
      if (!grid.includes(-1)) { b.stop(); b.box.classList.add('right'); hush(); later(done, 900); return }
      say.textContent = `${SKILLS[proof.skill].name}.`
      watch()
      return
    }
    b.clear(c)
    sfx.bad()
    if (proof) { help(proof.skill); b.board.light(proof.line, proof.from, c); say.textContent = proof.why }
    else say.textContent = 'Nothing proves that square yet. Leave it and find one you’re sure of.'
  }
  const b = playBoard(p.n, signs, grid, judge)
  const done = () => {
    const kinds = [...new Set(needed)]
    sfx.win()
    $('train-count').textContent = 'Solved'
    body(el('h2', {textContent: clock(performance.now() - t0)}), el('p', {className: 'train-lede', textContent: kinds.length ? `You needed help with ${kinds.map(s => SKILLS[s].name.toLowerCase()).join(', ')}. Training will bring those up more.` : 'Solved with no help at all.'}),
      kinds.length ? big(`Train ${SKILLS[kinds[0]].name.toLowerCase()}`, () => session(kinds[0])) : big('Start training', () => session()), big('Another puzzle', coached, true), el('button', {className: 'text', textContent: 'All patterns', onclick: menu}))
  }
  body(el('h2', {textContent: 'Tango with a coach'}), b.box, say)
  watch()
}

// ---- after a solo race ------------------------------------------------------------
/** games: [{p, log, solved}]. Updates what to practise and returns the report, or null if no Tango was played. */
export function raceReport(games, train) {
  const seen = games.map(g => ({...g, r: review(g.p, g.log)})).filter(g => g.r.plays.length || g.r.moments.length)
  if (!seen.length) return null
  store = load()
  const moments = seen.flatMap(g => g.r.moments).sort((a, b) => b.ms - a.ms), cost = {}
  for (const m of moments) cost[m.step.skill] = (cost[m.step.skill] ?? 0) + m.ms
  for (const s in cost) missed(store, s)
  for (const g of seen) if (g.solved && !g.log.some(e => e.hint)) store.games = [...store.games, {size: g.p.n, ms: Math.round(g.r.ms)}].slice(-60)
  save(store)
  const worst = Object.keys(cost).sort((a, b) => cost[b] - cost[a])[0], top = moments.slice(0, 4), guesses = moments.filter(m => m.kind === 'guess' || m.kind === 'lucky').length
  const lede = el('p', {textContent: !worst ? 'No guesses, no mistakes and you never got stuck. Now it’s all about speed.'
    : `${SKILLS[worst].name} cost you the most, about ${Math.max(1, Math.round(cost[worst] / 1000))} seconds.${guesses > 1 ? ` You also guessed ${guesses} times.` : ''}`})
  const node = el('section', {className: 'coach'}, el('h3', {textContent: 'Your Tango'}), lede)
  if (top.length) {
    let at = 0
    const head = el('b'), why = el('p', {className: 'coach-why'}), holder = el('div', {className: 'train-board tango'}), count = el('span')
    const draw = () => {
      const m = top[at], b = tangoBoard(m.n, m.signs), grid = [...m.grid]
      grid[m.step.c] = m.step.v
      b.paint(grid, c => m.grid[c] >= 0)
      b.light(m.step.line, m.step.from, m.step.c)
      holder.replaceChildren(b.svg)
      head.textContent = caption(m)
      why.textContent = `${SKILLS[m.step.skill].name}: ${m.step.why}`
      count.textContent = `${at + 1} of ${top.length}`
    }
    const move = by => () => { at = (at + by + top.length) % top.length; draw() }
    draw()
    node.append(head, holder, why)
    if (top.length > 1) node.append(el('div', {className: 'coach-nav'}, el('button', {className: 'small', textContent: 'Back', onclick: move(-1)}), count, el('button', {className: 'small', textContent: 'Next', onclick: move(1)})))
  }
  node.append(big(worst ? `Train ${SKILLS[worst].name.toLowerCase()}` : 'Tango trainer', () => train(worst), true))
  return node
}
document.addEventListener('click', e => { if (e.target.id === 'train-back') { hush(); back() } })
