import {zipView} from './zip.js'
import {KINDS} from '../puzzles.js'
import {UnzipLine} from '../puzzles/unzip.js'
import {shuffled} from '../puzzles/grid.js'
import {el, draw} from '../dom.js'
import {sfx} from '../sound.js'

// A Zip where the letters sit round a polygon as well, joined up in the order you've been
// through them. Tapping the polygon shuffles it, for anyone stuck on the anagram.
export function unzipView(p, stage, done) {
  const N = p.word.length, line = new UnzipLine(p), letters = [...p.word.toUpperCase()], all = letters.map((_, i) => i)
  const corner = k => { const a = (k / N) * 2 * Math.PI - Math.PI / 2; return [100 + 78 * Math.cos(a), 100 + 78 * Math.sin(a)] }
  let place = all, told = false // place: which corner each letter is on
  const web = draw('polyline', {class: 'u-web'})
  const nodes = letters.map(l => draw('g', {class: 'u-node'}, draw('circle', {r: 21}), Object.assign(draw('text', {y: 9}), {textContent: l})))
  const wheel = el('button', {className: 'u-wheel', ariaLabel: 'Shuffle the letters'}, draw('svg', {viewBox: '0 0 200 200'}, draw('polygon', {points: all.map(corner).join(' ')}), web, ...nodes))
  const word = el('b', {className: 'u-word'}), strip = el('div', {className: 'u-strip'}, wheel, el('div', {}, el('h2', {textContent: KINDS.unzip.name}), el('p', {textContent: KINDS.unzip.about}), word))
  const settle = () => nodes.forEach((g, i) => { const [x, y] = corner(place[i]); g.style.transform = `translate(${x}px, ${y}px)` })
  const drawn = () => {
    const passed = line.passed
    nodes.forEach((g, i) => { g.classList.toggle('on', passed.includes(i)); g.classList.toggle('end', passed.at(-1) === i) })
    web.setAttribute('points', passed.map(i => corner(place[i])).join(' '))
    word.textContent = line.spelled.toUpperCase().padEnd(N, '·')
    if (!line.full) { told = false; strip.classList.remove('wrong') } else if (!line.solved && !told) { told = true; strip.classList.add('wrong'); sfx.bad() }
  }
  const shuffle = () => {
    const was = String(place)
    do place = shuffled(all, Math.random); while (String(place) === was || all.every(i => place[i] === i))
    settle()
    drawn()
  }
  wheel.onpointerdown = e => { e.preventDefault(); shuffle(); sfx.place() }
  const zip = zipView(p, stage, done, {line, labels: letters, drawn})
  shuffle()
  return Object.assign(zip, {strip})
}
