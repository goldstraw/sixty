// Puzzle race: the same puzzles on every phone, first to finish wins. This file is the
// playing surface. main.js decides when a race starts and tells the other players how it goes.
import {KINDS} from './puzzles.js'
import {zipView} from './views/zip.js'
import {patchesView} from './views/patches.js'
import {tangoView} from './views/tango.js'
import {unzipView} from './views/unzip.js'
import {sumbreakView} from './views/sumbreak.js'
import {$, el, clock} from './dom.js'
import {ICONS} from './icons.js'
import {sfx} from './sound.js'

const VIEWS = {zip: zipView, patches: patchesView, tango: tangoView, unzip: unzipView, sumbreak: sumbreakView}
const COUNTDOWN = [3, 2, 1]

/** race: {puzzles, startsAt, hintMs}. on: {progress(), finish()}. Returns the live state. */
export function runRace(race, on) {
  const {puzzles, startsAt, hintMs} = race
  const state = {done: puzzles.map(() => false), splits: puzzles.map(() => 0), penalty: 0, time: null, get part() { return views[at]?.part ?? 0 }}
  const stages = puzzles.map(p => el('div', {className: `stage ${p.kind}`, hidden: true})), views = []
  let at = 0, since = startsAt, told = 0, beat = null, stopped = false
  $('stages').replaceChildren(...stages)
  puzzles.forEach((p, i) => { views[i] = VIEWS[p.kind](p, stages[i], () => solved(i)) })
  const tabs = puzzles.map((p, i) => el('button', {className: 'tab', innerHTML: ICONS[p.kind], ariaLabel: `Puzzle ${i + 1}, ${KINDS[p.kind].name}`, onclick: () => { if (live() && !state.done[i]) go(i) }}))
  $('tabs').replaceChildren(...tabs)
  $('tabs').classList.toggle('many', tabs.length > 10)

  const live = () => !stopped && state.time === null && Date.now() >= startsAt
  const total = () => Date.now() - startsAt + state.penalty
  function go(i) {
    const now = Math.max(Date.now(), startsAt)
    state.splits[at] += now - since
    since = now
    views[at].shown?.(false, now)
    at = i
    views[i].shown?.(true, now)
    stages.forEach((s, k) => { s.hidden = k !== i })
    tabs.forEach((t, k) => { t.classList.toggle('now', k === i); t.classList.toggle('done', state.done[k]) })
    const p = puzzles[i]
    $('puzzle-name').textContent = KINDS[p.kind].name
    $('puzzle-about').textContent = KINDS[p.kind].about
    $('undo').hidden = !views[i].undo
    $('strip').replaceChildren(...(views[i].strip ? [views[i].strip] : []))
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
  $('undo').onclick = () => { if (live() && !state.done[at]) views[at].undo?.() }
  $('clear').onclick = () => { if (live() && !state.done[at]) views[at].clear() }
  state.key = e => {
    if (!live() || !views[at].key || state.done[at] || !/^([a-z]|Backspace)$/i.test(e.key)) return
    e.preventDefault()
    views[at].key(e.key)
  }
  state.tangos = () => puzzles.flatMap((p, i) => (p.kind === 'tango' ? [{p, log: views[i].log, solved: views[i].solved()}] : []))
  state.stop = () => { if (!stopped && state.time === null) views[at].shown?.(false, Date.now()); stopped = true; clearInterval(beat) }
  go(0)
  since = startsAt
  tick()
  beat = setInterval(tick, 100)
  return state
}
