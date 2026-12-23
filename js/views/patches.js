import {fits, overlap, inside, reach} from '../puzzles/patches.js'
import {el, drag} from '../dom.js'
import {sfx} from '../sound.js'

export function patchesView(p, stage, done) {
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
