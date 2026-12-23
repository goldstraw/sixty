import {el} from '../dom.js'
import {sfx} from '../sound.js'

export function anagramView(p, stage, done, {words}) {
  const N = 9, letters = [...p.letters]
  let picked = [], fixed = 0, won = false
  let tray = letters.map((_, i) => i) // which spot in the 3x3 block each letter sits in
  const slots = letters.map((_, i) => { const s = el('i', {className: 'a-slot'}); s.style.left = `${i * 100 / N}%`; return s })
  const tiles = letters.map((l, i) => {
    const t = el('button', {className: 'a-tile', textContent: l})
    t.onpointerdown = e => { e.preventDefault(); tap(i) }
    return t
  })
  stage.append(...slots, ...tiles)
  const render = () => tiles.forEach((t, i) => {
    const k = picked.indexOf(i), spot = tray[i]
    t.classList.toggle('up', k >= 0)
    t.classList.toggle('fixed', k >= 0 && k < fixed)
    // Tiles are a third of the block wide, and shrink to a ninth to sit in the word.
    t.style.transform = k >= 0
      ? `translate(${(k / N) * 300 - 33.3}%, -27.3%) scale(.31)`
      : `translate(${(spot % 3) * 84 + 16}%, ${Math.floor(spot / 3) * 82 + 40}%) scale(.78)`
  })
  const check = () => {
    if (picked.length < N) return
    const word = picked.map(i => letters[i]).join('')
    if (word === p.answer || words.has(word)) { won = true; done(); return }
    stage.classList.add('wrong')
    sfx.bump()
    setTimeout(() => stage.classList.remove('wrong'), 400)
  }
  const tap = i => {
    if (won) return
    const k = picked.indexOf(i)
    if (k >= 0 && k < fixed) return sfx.bump()
    if (k >= 0) { picked.splice(k, 1); sfx.step(2) } else { picked.push(i); sfx.step(picked.length * 2) }
    render()
    check()
  }
  render()
  return {
    get part() { return Math.min(picked.length / N, 0.9) },
    hint() {
      fixed = Math.min(N, fixed + 2)
      const free = letters.map((_, i) => i), next = []
      for (const ch of p.answer.slice(0, fixed)) next.push(free.splice(free.findIndex(i => letters[i] === ch), 1)[0])
      picked = next
      sfx.reach(fixed)
      render()
      check()
    },
    clear() { picked = picked.slice(0, fixed); sfx.bump(); render() },
    shuffle() {
      const spots = tray.map((_, i) => i)
      for (let i = N - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]] }
      tray = spots
      sfx.place()
      render()
    },
    key(k) {
      if (k === 'Backspace') { if (picked.length > fixed) { picked.pop(); sfx.step(2); render() } return }
      const i = letters.findIndex((l, j) => l === k.toLowerCase() && !picked.includes(j))
      if (i >= 0) tap(i)
    }
  }
}
