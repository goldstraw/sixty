import {zipView} from './zip.js'
import {KINDS} from '../puzzles.js'
import {el} from '../dom.js'
import {sfx} from '../sound.js'

// Two steps: tap the letters into the right order, then draw the line through them.
export function unzipView(p, stage, done, {tell}) {
  const N = p.word.length, letters = [...p.word] // letter i is on square p.nums[i]
  let picked = [], fixed = 0, spelled = false
  const slots = letters.map((_, k) => { const b = el('button', {className: 'u-slot'}); b.onpointerdown = e => { e.preventDefault(); drop(k) }; return b })
  const strip = el('div', {className: 'u-strip'}, ...slots)
  const zip = zipView(p, stage, done, {labels: letters.map(l => l.toUpperCase()), locked: true,
    tap(cell) { const i = p.nums.indexOf(cell); if (i >= 0) pick(i) },
    draws(due) { slots.forEach((s, k) => { s.classList.toggle('done', k < due); s.classList.toggle('next', k === due) }) }})
  const render = () => {
    strip.classList.remove('wrong')
    slots.forEach((s, k) => { s.textContent = picked[k] === undefined ? '' : letters[picked[k]]; s.classList.toggle('full', k < picked.length) })
    zip.dots.forEach((d, i) => d.classList.toggle('used', !spelled && picked.includes(i)))
  }
  const drop = k => {
    if (spelled || k >= picked.length) return
    if (k < fixed) return sfx.bump()
    picked.splice(k, 1)
    sfx.step(2)
    render()
  }
  const pick = i => {
    const k = picked.indexOf(i)
    if (k >= 0) return drop(k)
    if (picked.length === N) return sfx.bump()
    picked.push(i)
    sfx.step(picked.length * 2)
    render()
    check()
  }
  const check = () => {
    if (picked.length < N) return
    if (picked.every((i, k) => i === k)) {
      spelled = true
      sfx.power()
      strip.classList.add('spelled')
      tell(KINDS.unzip.then)
      render()
      return zip.unlock()
    }
    strip.classList.add('wrong')
    sfx.bad()
  }
  render()
  return {
    strip,
    get about() { return spelled ? KINDS.unzip.then : KINDS.unzip.about },
    get part() { return spelled ? 0.4 + zip.part * 0.6 : (picked.length / N) * 0.35 },
    hint() {
      if (spelled) return zip.hint()
      fixed = Math.min(N, fixed + 2)
      picked = letters.map((_, i) => i).slice(0, fixed)
      sfx.reach(fixed)
      render()
      check()
    },
    clear() { if (spelled) return zip.clear(); picked = picked.slice(0, fixed); sfx.bump(); render() },
    key(k) {
      if (spelled) return
      if (k === 'Backspace') return drop(picked.length - 1)
      const i = letters.indexOf(k.toLowerCase())
      if (i >= 0 && !picked.includes(i)) pick(i)
    }
  }
}
