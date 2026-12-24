import {Sumbreak, label, nextTo} from '../puzzles/sumbreak.js'
import {draw, drag} from '../dom.js'
import {sfx} from '../sound.js'

// A colour for each doubling, cool to warm. Others, such as 3, fall in between.
const RAMP = ['a9d8f5', '8fdcc4', 'bfe077', 'ffd23f', 'ffab52', 'ff8a7a', 'f592c4', 'bda3f5', '93b4f7', 'dcb88f', 'c9c5bd'].map(x => [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16)))
const colour = v => {
  const t = Math.min(Math.log2(v), RAMP.length - 1), i = Math.floor(t), next = RAMP[Math.min(i + 1, RAMP.length - 1)]
  return `rgb(${RAMP[i].map((x, k) => Math.round(x + (next[k] - x) * (t - i)))})`
}
const DOUBLE = 350 // ms between the taps of a double tap
const radius = v => (v < 0 ? 27 : Math.min(21 + 2.4 * Math.log2(v), 45))
const flower = r => 'M' + Array.from({length: 72}, (_, k) => { const a = (k / 36) * Math.PI, q = r * (0.93 + 0.09 * Math.cos(8 * a)); return [q * Math.sin(a), -q * Math.cos(a)].map(x => x.toFixed(1)) }).join('L') + 'Z'
/** The neck between two circles that are nearly touching. */
function neck([x, y], r, [X, Y], R) {
  const d = Math.hypot(X - x, Y - y), pull = Math.min(1, (r + R + 22 - d) / 22)
  if (pull <= 0 || d <= Math.abs(r - R) + 1) return ''
  const a = Math.atan2(Y - y, X - x), s = 0.35 + 0.5 * pull, at = (x, y, r, t) => [x + r * Math.cos(t), y + r * Math.sin(t)]
  const m = (r + (d - r - R) / 2) / d, w = Math.min(r, R) * 0.62 * pull, side = k => [x + (X - x) * m + k * w * Math.sin(a), y + (Y - y) * m - k * w * Math.cos(a)]
  return `M${at(x, y, r, a - s)}Q${side(1)} ${at(X, Y, R, a + Math.PI + s)}L${at(X, Y, R, a + Math.PI - s)}Q${side(-1)} ${at(x, y, r, a + s)}Z`
}

export function sumbreakView(p, stage, done) {
  const {w, h} = p, long = Math.max(w, h), game = new Sumbreak(p), mid = c => [(c % w) * 100 + 50, Math.floor(c / w) * 100 + 50]
  // The stage is square, so a tall board sits in the middle of it.
  const point = pt => [pt[0] * long - (long - w) / 2, pt[1] * long - (long - h) / 2]
  const squares = p.cells.map((_, c) => draw('rect', {x: (c % w) * 100 + 3, y: Math.floor(c / w) * 100 + 3, width: 94, height: 94, rx: 16, class: 'p-cell'}))
  const join = draw('path', {}), layer = draw('g', {})
  stage.append(draw('svg', {viewBox: `0 0 ${w * 100} ${h * 100}`}, ...squares, join, layer))
  const put = (node, [x, y]) => { node.style.transform = `translate(${x}px, ${y}px)` }
  function tile(v, c) {
    const r = radius(v), shape = v > 0 ? draw('circle', {r, fill: colour(v)}) : v > -100 ? draw('rect', {x: 2 - r, y: 2 - r, width: 2 * r - 4, height: 2 * r - 4, rx: 9}) : draw('path', {d: flower(r + 2)})
    const size = v < 0 ? 23 : 19 + r * 0.24 - (v > 999 ? 5 : v > 99 ? 2 : 0)
    const node = draw('g', {class: v < 0 ? 'p-tile special' : 'p-tile'}, draw('g', {}, shape, Object.assign(draw('text', {y: size * 0.35, 'font-size': size}), {textContent: label(v)})))
    put(node, mid(c))
    return node
  }
  let tiles = [], held = null, picked = null, pickedAt = 0
  const render = () => {
    join.setAttribute('d', '')
    tiles = game.cells.map((v, c) => (v ? tile(v, c) : null))
    layer.replaceChildren(...tiles.filter(Boolean))
    squares.forEach((s, c) => s.classList.toggle('gone', !game.cells[c]))
    stage.classList.toggle('stuck', game.stuck)
    picked = null
  }
  /** Set a node off from somewhere, to glide to where it belongs. */
  const glide = (node, from, to) => { put(node, from); node.getBoundingClientRect(); node.classList.add('glide'); put(node, to) }
  const pick = c => { if (picked !== null) tiles[picked].classList.remove('picked'); picked = c; pickedAt = performance.now(); if (c !== null) tiles[c].classList.add('picked') }
  function merge(from, onto, at = mid(from)) {
    const v = game.cells[from]
    if (!game.go(from, onto)) return false
    render()
    const ghost = tile(v, from) // finishes its trip underneath the new tile
    layer.prepend(ghost)
    glide(ghost, at, mid(onto))
    setTimeout(() => ghost.remove(), 130)
    tiles[onto].classList.add('pop')
    if (game.solved) done()
    else if (game.stuck) sfx.bad()
    else sfx.reach(game.past.length)
    return true
  }
  function unmerge(undone) {
    if (!undone.length) return false
    render()
    for (const [from, onto] of undone) glide(tiles[from], mid(onto), mid(from))
    sfx.step(1)
    return true
  }
  const back = () => { const last = game.undo(); if (last) unmerge([last]) }
  drag(stage, {
    down(pt) {
      const [x, y] = point(pt), c = Math.floor(y) * w + Math.floor(x)
      if (game.solved || x < 0 || y < 0 || x >= w || y >= h || !game.cells[c]) return
      held = {c, from: [x, y], onto: null, at: mid(c), moved: false}
      tiles[c].classList.remove('glide')
      layer.append(tiles[c])
    },
    move(pt, show) {
      if (!held || !show) return
      const [x, y] = point(pt), {c, from} = held, dx = (x - from[0]) * 100, dy = (y - from[1]) * 100, wide = Math.abs(dx) >= Math.abs(dy), far = Math.abs(wide ? dx : dy)
      if (far > 6) held.moved = true
      if (!held.moved) return
      const [X, Y] = mid(c), step = wide ? [Math.sign(dx), 0] : [0, Math.sign(dy)], to = [X + step[0] * 100, Y + step[1] * 100]
      const next = nextTo(c, w, h).find(d => String(mid(d)) === String(to)) ?? null, ok = next !== null && game.can(c, next)
      const go = ok ? Math.min(far, 100) : 12 * (1 - Math.exp(-far / 40)) // the other ways only give a little
      const onto = ok && go > 42 ? next : null
      if (onto !== held.onto && onto !== null) sfx.snap()
      held.onto = onto
      held.at = [X + step[0] * go, Y + step[1] * go]
      put(tiles[c], held.at)
      if (ok) join.setAttribute('fill', colour(Math.max(game.cells[c], game.cells[next])))
      join.setAttribute('d', ok ? neck(held.at, radius(game.cells[c]) - 1, mid(next), radius(game.cells[next]) - 1) : '')
    },
    up(ok) {
      if (!held) return
      const {c, onto, at, moved} = held
      held = null
      join.setAttribute('d', '')
      if (ok && onto !== null) return void merge(c, onto, at)
      if (moved) { glide(tiles[c], at, mid(c)); if (ok) sfx.bump(); return }
      // Two quick taps on a tile split it again. A tap that merged doesn't count as the first.
      if (ok && picked === c && performance.now() - pickedAt < DOUBLE && unmerge(game.rewind(c))) return
      if (ok && !(picked !== null && merge(picked, c))) pick(picked === c ? null : c) // or tap one tile, then the other
    }
  })
  render()
  return {
    get part() { return game.past.length / game.total },
    undo: back,
    hint() {
      const step = game.hint()
      render()
      if (!step) return
      tiles[step[1]].classList.add('pop')
      if (game.solved) done(); else sfx.place()
    },
    clear() { while (game.undo()); sfx.bump(); render() }
  }
}
