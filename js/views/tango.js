import {tangoSigns, tangoStart, tangoFaults, deduceTango} from '../puzzles/tango.js'
import {tangoBoard} from './tango-board.js'
import {drag} from '../dom.js'
import {sfx} from '../sound.js'

export function tangoView(p, stage, done) {
  const n = p.n, signs = tangoSigns(p), grid = tangoStart(p), fixed = new Set(p.given)
  const board = tangoBoard(n, signs), cells = board.cells, log = [] // the log is for the coach
  const note = e => log.push({at: Date.now(), ...e})
  stage.append(board.svg)
  let brush = null, last = null, won = false, warn = null
  const render = () => {
    board.paint(grid, c => fixed.has(c))
    const bad = tangoFaults(n, grid, signs), show = () => cells.forEach((g, c) => g.classList.toggle('bad', bad.has(c)))
    clearTimeout(warn)
    cells.forEach((g, c) => { if (!bad.has(c)) g.classList.remove('bad') })
    if (bad.size) warn = setTimeout(show, 600) // time to tap again for a moon before anything is called wrong
    else if (!grid.includes(-1) && !won) { won = true; done() }
  }
  const set = (c, v) => { grid[c] = v; note({c, v}); sfx.step(v < 0 ? 1 : v ? 4 : 8); render() }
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
      note({c, v: grid[c], hint: true})
      fixed.add(c)
      sfx.place()
      render()
    },
    log, solved: () => won,
    shown(yes, at) { note({shown: yes, at}) },
    clear() { note({clear: true}); grid.forEach((_, c) => { if (!fixed.has(c)) grid[c] = -1 }); sfx.bump(); render() }
  }
}
