// The Tango trainer: quick drills that adapt to you, a puzzle with a coach watching, and the
// report after a solo race. What to practise is decided in coach.js.
import {SKILLS, ORDER, proofs, best, review, caption, restore, strength, grade, record, missed, parFor, pickSkill, position, practicePuzzle, sprintPuzzle, breakdown, blindSpot} from './coach.js'
import {tangoSigns, tangoStart} from './puzzles/tango.js'
import {tangoBoard} from './views/tango-board.js'
import {$, el, clock} from './dom.js'
import {sfx} from './sound.js'

const KEY = 'sixty-tango', DRILLS = 16, SPRINT = 60000
const secs = ms => `${(ms / 1000).toFixed(1)}s`
function load() { try { return restore(JSON.parse(localStorage.getItem(KEY))) } catch { return restore(null) } }
const save = store => { try { localStorage.setItem(KEY, JSON.stringify(store)) } catch { /* private tab: lasts until it's closed */ } }
let store = load(), timers = [], back = () => {}
const later = (f, ms) => { timers.push(setTimeout(f, ms)) }
const hush = () => { timers.forEach(clearTimeout); timers = [] }
export const stopTrainer = hush

const body = (...kids) => { hush(); $('train-body').replaceChildren(...kids); scrollTo(0, 0) }
const big = (text, onclick, quiet) => el('button', {className: 'big' + (quiet ? ' quiet' : ''), textContent: text, onclick})
const meter = s => { const i = el('i'); i.style.width = `${Math.round(strength(store, s) * 100)}%`; return el('span', {className: 'meter' + (grade(store, s) === 'Cracked' ? ' full' : '')}, i) }

/** focus: a technique to drill, or 'sprint', or 'sprint gap' and so on. */
export function openTrainer(goBack, focus) {
  back = goBack
  store = load()
  if (focus?.startsWith('sprint')) sprint(focus.slice(7)); else if (focus) session(focus); else menu()
}
function menu() {
  $('train-count').textContent = ''
  const costly = ORDER.filter(s => store.skills[s].missed >= 1).sort((a, b) => store.skills[b].missed - store.skills[a].missed)[0]
  const games = store.games.filter(g => g.size === 6).map(g => g.ms), mean = a => a.reduce((x, y) => x + y, 0) / a.length
  body(el('h2', {textContent: 'Tango trainer'}),
    el('p', {className: 'train-lede', textContent: costly ? `${SKILLS[costly].name} have been costing you time, so you’ll see more of those.`
      : 'Four patterns fill almost every square. Learn to see them without thinking, then learn the few tricks for when you’re stuck.'}),
    big('Start training', () => session()), big(`60-second sprint${store.sprint ? ` (best ${store.sprint})` : ''}`, () => sprint(), true), big('Play with a coach', coached, true),
    el('div', {className: 'skills'}, ...ORDER.map(s => el('button', {onclick: () => session(s)}, el('b', {textContent: SKILLS[s].name}), el('span', {textContent: grade(store, s)}), meter(s)))),
    el('p', {className: 'train-lede', textContent: games.length ? `Medium Tango alone: best ${clock(Math.min(...games))}, ${games.length > 1 ? `last ${Math.min(5, games.length)} average ${clock(mean(games.slice(-5)))}` : 'one played'}.` : 'Tap a pattern to work on that one. Solo races also feed in here.'}))
}

/** A board that takes taps the way the race does: once for a sun, twice for a moon. Nothing is
    judged on the tap itself, because plenty of people tap first and decide after. `settle` gets
    the untested squares, as cell -> {v, at}, once there's been no tap for `patience(...)` ms. */
function playBoard(n, signs, grid, {allow = () => true, tapped = () => {}, patience, settle}) {
  const board = tangoBoard(n, signs), start = [...grid], box = el('div', {className: 'train-board tango'}, board.svg), pending = new Map()
  let id = null, live = true
  const paint = () => board.paint(grid, c => start[c] >= 0)
  const check = () => { clearTimeout(id); if (live && pending.size) settle(pending) }
  box.onpointerdown = e => {
    if (!live) return
    e.preventDefault()
    const r = box.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * n), y = Math.floor((e.clientY - r.top) / r.height * n), c = y * n + x
    if (x < 0 || y < 0 || x >= n || y >= n) return
    if (start[c] >= 0 || !allow(c)) return sfx.bump()
    grid[c] = grid[c] === 1 ? -1 : grid[c] + 1
    if (grid[c] < 0) pending.delete(c); else pending.set(c, {v: grid[c], at: performance.now()})
    sfx.step(grid[c] < 0 ? 1 : grid[c] ? 4 : 8)
    paint()
    clearTimeout(id)
    tapped(pending)
    if (pending.size) timers.push(id = setTimeout(check, patience(pending, grid[c])))
  }
  paint()
  return {box, board, paint, check, pending, lock(c) { start[c] = grid[c]; pending.delete(c); paint() }, clear(c) { grid[c] = -1; pending.delete(c); paint() }, stop() { live = false; clearTimeout(id) }}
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
    const grid = [...item.grid], b = playBoard(item.n, item.signs, grid, {})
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
    const right = ([c, {v}]) => found.get(c)?.v === v
    const settle = pending => {
      const all = [...pending], wrong = all.find(x => !right(x))
      if (wrong) { const proof = found.get(wrong[0]); return fail(proof ? 'Not quite.' : 'Nothing proves that square yet, so it’s a guess.', proof ?? step) }
      const [c, {at}] = all.at(-1), proof = found.get(c), ms = at - t0, slow = ms > par * 2.5
      end(proof.skill, true, ms)
      b.board.light(proof.line, proof.from, c)
      b.box.classList.add('right')
      sfx.place()
      say.textContent = slow ? `${secs(ms)}. ${proof.why}` : `${secs(ms)} ${ms <= par ? 'Fast!' : 'Good.'}`
      if (slow) go.replaceChildren(big('Next', next)); else { go.replaceChildren(); later(next, 700) }
    }
    const button = el('button', {className: 'small', onclick: () => { if (!over) b.pending.size ? b.check() : fail('', step) }})
    const label = () => { button.textContent = b.pending.size ? 'Check' : 'Show me' }
    // A second tap gives a moon, so that's an answer. One tap might still be thinking.
    const b = playBoard(item.n, item.signs, grid, {settle, tapped: () => label(), allow: c => hunt || step.line.includes(c),
      patience: (pending, v) => ([...pending].every(right) ? (v ? 0 : 1200) : v ? 1200 : 2500)})
    label()
    if (!hunt) b.board.light(step.line)
    go.append(button)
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
  const sure = [...grid], answer = [...p.answer].map(Number) // sure: only squares that have been checked
  let found = proofs(p.n, sure, signs), nudged = false
  const help = skill => { if (!nudged) { nudged = true; needed.push(skill); missed(store, skill); save(store) } }
  const watch = () => { // the longer you go without a tap, the more it tells you
    hush()
    b.board.light()
    nudged = false
    let step
    later(() => {
      step = best(p.n, sure, signs, new Map([...found].filter(([c]) => grid[c] < 0)))
      if (!step) return
      help(step.skill)
      say.textContent = `Look for ${SKILLS[step.skill].look}.${step.opens > 1 ? ` It opens up ${step.opens} more squares.` : ''}`
    }, 7000)
    later(() => { if (step) b.board.light(step.line, step.from) }, 13000)
    later(() => { if (step) { b.board.light(step.line, step.from, step.c); say.textContent = step.why } }, 20000)
  }
  const settle = pending => {
    let last = null
    for (let more = true; more;) { // one square can prove the next, so keep going round
      more = false
      for (const [c, {v}] of [...pending]) if (found.get(c)?.v === v) {
        last = found.get(c)
        sure[c] = v
        b.lock(c)
        found = proofs(p.n, sure, signs)
        more = true
      }
    }
    if (last) sfx.place()
    if (!sure.includes(-1)) { b.stop(); b.box.classList.add('right'); hush(); return later(done, 900) }
    watch()
    if (!pending.size) { say.textContent = `${SKILLS[last.skill].name}.`; return }
    // Point out one problem and leave the rest alone.
    const [c] = [...pending.keys()].sort((a, b) => found.has(b) - found.has(a)), proof = found.get(c)
    b.clear(c)
    sfx.bad()
    if (proof) { help(proof.skill); b.board.light(proof.line, proof.from, c); say.textContent = proof.why }
    else say.textContent = 'Nothing proves that square yet. Leave it and find one you’re sure of.'
  }
  const b = playBoard(p.n, signs, grid, {settle, tapped: watch, patience: () => (grid.every((v, c) => v === answer[c]) ? 500 : 4000)})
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

// ---- sprint -----------------------------------------------------------------------
// Board after board for a minute, using only the basics. For speed, so nothing stops to explain.
// With a skill, each board has one thing to find, and nothing easier than that skill gives it.
function sprint(skill) {
  let ends = performance.now() + SPRINT, count = 0, b = null, over = false
  const say = el('p', {className: 'train-say', textContent: skill ? `${SKILLS[skill].tip} Find one, and the board changes. A wrong one costs 3 seconds.` : 'Fill as many squares as you can. A wrong one costs 3 seconds.'}), holder = el('div'), left = () => Math.max(0, ends - performance.now())
  const one = () => {
    const item = position(skill), grid = [...item.grid], good = ([c, {v}]) => item.found.get(c)?.v === v
    b = playBoard(item.n, item.signs, grid, {patience: (pending, v) => ([...pending].every(good) ? (v ? 0 : 450) : 1500), settle(pending) {
      const wrong = [...pending].filter(x => !good(x))
      for (const [c] of wrong) { b.clear(c); ends -= 3000 }
      if (wrong.length) { sfx.bad(); say.textContent = 'You can’t prove that one yet. −3 seconds.'; return }
      count++
      say.textContent = `${count} found`
      b.stop()
      sfx.place()
      if (!over) one()
    }})
    holder.replaceChildren(b.box)
  }
  const board = () => {
    if (skill) return one()
    const p = sprintPuzzle(), grid = tangoStart(p), answer = [...p.answer].map(Number), full = () => grid.every((v, c) => v === answer[c])
    b = playBoard(p.n, tangoSigns(p), grid, {patience: () => (full() ? 120 : 1500), settle(pending) {
      const wrong = [...pending].filter(([c, {v}]) => v !== answer[c]).map(([c]) => c)
      for (const c of [...pending.keys()]) if (!wrong.includes(c)) { b.lock(c); count++ }
      for (const c of wrong) { b.clear(c); ends -= 3000 }
      if (wrong.length) { sfx.bad(); say.textContent = `${count} squares. Wrong: −${wrong.length * 3} seconds.` } else say.textContent = `${count} squares`
      if (!grid.includes(-1) && !over) { b.stop(); sfx.place(); board() }
    }})
    holder.replaceChildren(b.box)
  }
  board()
  body(el('h2', {textContent: skill ? `${SKILLS[skill].name} sprint` : '60-second sprint'}), holder, say)
  const tick = setInterval(() => {
    $('train-count').textContent = `${Math.ceil(left() / 1000)}s`
    if (left()) return
    clearInterval(tick)
    over = true
    b.check() // whatever is on the board counts
    b.stop()
    if (skill) {
      sfx.end()
      $('train-count').textContent = 'Time!'
      return body(el('h2', {textContent: `${count} found`}), el('p', {className: 'train-lede', textContent: `${count ? `${secs(SPRINT / count)} each. ` : ''}${SKILLS[skill].tip}`}),
        big('Go again', () => sprint(skill)), big('60-second sprint, all patterns', () => sprint(), true), el('button', {className: 'text', textContent: 'All patterns', onclick: menu}))
    }
    const was = store.sprint
    store.sprint = Math.max(was, count)
    save(store)
    sfx.end()
    $('train-count').textContent = 'Time!'
    body(el('h2', {textContent: `${count} squares`}), el('p', {className: 'train-lede', textContent: `${count ? `${secs(SPRINT / count)} a square. ` : ''}${count > was ? (was ? `New best, up from ${was}.` : 'That’s your first score to beat.') : `Your best is ${was}.`} A Medium Tango has about 29 squares to fill.`}),
      big('Go again', () => sprint()), big('Start training', () => session(), true), el('button', {className: 'text', textContent: 'All patterns', onclick: menu}))
  }, 100)
  timers.push(tick)
}

// ---- after a solo race ------------------------------------------------------------
/** games: [{p, log, solved}]. Updates what to practise and returns the report, or null if no Tango was played. */
export function raceReport(games, train) {
  const seen = games.map(g => ({...g, r: review(g.p, g.log)})).filter(g => g.r.plays.length || g.r.moments.length)
  if (!seen.length) return null
  store = load()
  const moments = seen.flatMap(g => g.r.moments).sort((a, b) => b.ms - a.ms), plays = seen.flatMap(g => g.r.plays), parts = breakdown(plays)
  const cost = Object.fromEntries(parts.map(x => [x.skill, Math.max(0, x.over)]))
  for (const m of moments) if (m.kind !== 'slow') cost[m.step.skill] = (cost[m.step.skill] ?? 0) + m.ms
  const worst = Object.keys(cost).filter(s => cost[s] > 1000).sort((a, b) => cost[b] - cost[a])[0]
  for (const s of new Set([worst, ...moments.filter(m => m.kind !== 'slow').map(m => m.step.skill)])) if (s) missed(store, s)
  // Each finished game against the best before it, so there's always a next target.
  const lines = seen.filter(g => g.solved && !g.log.some(e => e.hint)).map(g => {
    const before = store.games.filter(x => x.size === g.p.n).map(x => x.ms), best = Math.min(...before), ms = Math.round(g.r.ms)
    store.games = [...store.games, {size: g.p.n, ms}].slice(-60)
    return `${clock(ms)}, ${secs(ms / g.r.plays.length)} a square. ${!before.length ? `Next target: ${clock(ms * 0.9)}.` : ms < best ? `Your best yet, by ${secs(best - ms)}. Next target: ${clock(ms * 0.9)}.` : `Your best is ${clock(best)}.`}`
  })
  save(store)
  const guesses = moments.filter(m => m.kind === 'guess' || m.kind === 'lucky').length, wrong = moments.filter(m => m.kind === 'wrong' || m.kind === 'guess').length, top = moments.slice(0, 4), longest = Math.max(...parts.map(x => x.total))
  const node = el('section', {className: 'coach'}, el('h3', {textContent: 'Your Tango'}), ...lines.map(t => el('b', {textContent: t})))
  if (parts.length) node.append(el('p', {className: 'coach-habit', textContent: blindSpot(plays)}),
    el('b', {textContent: 'Where the time went'}), el('div', {className: 'skills'}, ...parts.map(x => {
      const i = el('i')
      i.style.width = `${(x.total / longest) * 100}%`
      return el('div', {}, el('b', {textContent: SKILLS[x.skill].name}), el('span', {textContent: `${x.count} × ${secs(x.each)} = ${Math.round(x.total / 1000)}s`}), el('span', {className: 'meter'}, i))
    })))
  if (guesses || wrong) node.append(el('p', {textContent: [guesses ? `${guesses} ${guesses === 1 ? 'guess' : 'guesses'}` : '', wrong ? `${wrong} wrong` : ''].filter(Boolean).join(', ') + '.'}))
  if (top.length) {
    let at = 0
    const head = el('b', {className: 'coach-head'}), why = el('p', {className: 'coach-why'}), holder = el('div', {className: 'train-board tango'}), count = el('span')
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
  node.append(big(worst ? `Train ${SKILLS[worst].name.toLowerCase()}` : 'Tango trainer', () => train(worst), true), big(worst ? `${SKILLS[worst].name} sprint` : '60-second sprint', () => train(worst ? `sprint ${worst}` : 'sprint'), true))
  return node
}
document.addEventListener('click', e => { if (e.target.id === 'train-back') { hush(); back() } })
