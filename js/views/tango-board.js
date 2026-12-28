// Draws a Tango board. Shared by the race, the trainer and the race report.
import {draw} from '../dom.js'

export function tangoBoard(n, signs) {
  const cells = Array.from({length: n * n}, (_, c) => draw('g', {class: 't-cell', transform: `translate(${(c % n) * 100 + 50} ${Math.floor(c / n) * 100 + 50})`},
    draw('rect', {x: -48, y: -48, width: 96, height: 96, rx: 16}),
    draw('circle', {class: 't-sun', r: 23}),
    draw('path', {class: 't-moon', d: 'M6.4-19.4A20.1 20.1 0 1 0 19.1 8.7A16.8 16.8 0 0 1 6.4-19.4z'})))
  const marks = signs.map(([a, b, same]) => draw('g', {class: 't-sign', transform: `translate(${b - a === 1 ? (b % n) * 100 : (a % n) * 100 + 50} ${b - a === 1 ? Math.floor(a / n) * 100 + 50 : Math.floor(b / n) * 100})`},
    draw('g', {transform: `scale(${Math.max(1, n / 6)})`}, draw('circle', {r: 11}), draw('path', {d: same ? 'M-5.1-3H5.1M-5.1 3H5.1' : 'M-5-5L5 5M5-5L-5 5'})))) // never smaller on a bigger board
  return {
    svg: draw('svg', {viewBox: `0 0 ${n * 100} ${n * 100}`}, ...cells, ...marks), cells,
    paint(grid, fixed) { cells.forEach((g, c) => { g.classList.toggle('sun', grid[c] === 0); g.classList.toggle('moon', grid[c] === 1); g.classList.toggle('fixed', fixed(c)) }) },
    /** Lights up a line, the evidence in it, and the square it proves. No arguments: everything normal. */
    light(line = null, from = [], target = -1) {
      cells.forEach((g, c) => { g.classList.toggle('dim', !!line && !line.includes(c)); g.classList.toggle('why', from.includes(c)); g.classList.toggle('ask', c === target) })
      marks.forEach((g, i) => g.classList.toggle('dim', !!line && !(line.includes(signs[i][0]) && line.includes(signs[i][1]))))
    }
  }
}
