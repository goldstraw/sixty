import {ZipLine} from '../puzzles/zip.js'
import {draw, drag} from '../dom.js'
import {sfx} from '../sound.js'

/** `labels` replace the numbers. While `locked`, nothing is drawn and the order isn't given away;
    taps on squares go to `tap` instead. */
export function zipView(p, stage, done, {labels = p.nums.map((_, i) => i + 1), locked = false, tap, draws} = {}) {
  const n = p.n, line = new ZipLine(p), mid = c => [(c % n) * 100 + 50, Math.floor(c / n) * 100 + 50]
  const cells = Array.from({length: n * n}, (_, c) => draw('rect', {x: (c % n) * 100 + 3, y: Math.floor(c / n) * 100 + 3, width: 94, height: 94, rx: 16, class: 'z-cell'}))
  const track = draw('polyline', {class: 'z-line'}), head = draw('circle', {r: 33, class: 'z-head'})
  const walls = p.walls.map(w => {
    const [a, b] = w.split('-').map(Number), x = (b % n) * 100, y = Math.floor(b / n) * 100
    return draw('line', b - a === 1 ? {x1: x, x2: x, y1: y + 6, y2: y + 94, class: 'z-wall'} : {x1: x + 6, x2: x + 94, y1: y, y2: y, class: 'z-wall'})
  })
  const dots = p.nums.map((c, i) => draw('g', {class: 'z-dot', transform: `translate(${mid(c)})`}, draw('circle', {r: 29}), Object.assign(draw('text', {y: 12}), {textContent: labels[i]})))
  stage.append(draw('svg', {viewBox: `0 0 ${n * 100} ${n * 100}`}, ...cells, ...walls, track, head, ...dots))
  let tip = null, bumped = null
  const render = () => {
    stage.classList.toggle('locked', locked)
    if (locked) return
    draws?.(line.due)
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
    if (locked || line.solved) return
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
      if (locked) return tap(cellAt(pt))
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
    dots, unlock() { locked = false; render() },
    get part() { return line.path.length / (n * n) },
    hint() { line.hint(); sfx.reach(line.due); render(); if (line.solved) finish() },
    clear() { line.path.length = 1; sfx.bump(); render() }
  }
}
