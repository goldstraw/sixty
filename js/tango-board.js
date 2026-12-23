// Draws a Tango board. Shared by the race, the trainer and the race report.
const draw = (tag, attrs, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids); return n }
export function tangoBoard(n, signs) {
  const cells = Array.from({length: n * n}, (_, c) => draw('g', {class: 't-cell', transform: `translate(${(c % n) * 100 + 50} ${Math.floor(c / n) * 100 + 50})`},
    draw('rect', {x: -47, y: -47, width: 94, height: 94, rx: 16}),
    draw('g', {class: 't-sun'}, draw('circle', {r: 19}), draw('path', {d: 'M0-28v-6M0 28v6M-28 0h-6M28 0h6M-20-20l-4-4M20 20l4 4M-20 20l-4 4M20-20l4-4'})),
    draw('path', {class: 't-moon', d: 'M10-29A30 30 0 1 0 29 13A25 25 0 0 1 10-29z'})))
  const marks = signs.map(([a, b, same]) => draw('g', {class: 't-sign', transform: `translate(${b - a === 1 ? (b % n) * 100 : (a % n) * 100 + 50} ${b - a === 1 ? Math.floor(a / n) * 100 + 50 : Math.floor(b / n) * 100})`},
    draw('circle', {r: 17}), draw('path', {d: same ? 'M-7-4.5H7M-7 4.5H7' : 'M-6-6L6 6M6-6L-6 6'})))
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
