// Small helpers for building the page.
export const $ = id => document.getElementById(id)
export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
export const draw = (tag, attrs, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids); return n }
export const clock = ms => { const s = Math.max(0, ms) / 1000; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` }

/** One finger at a time, positions as fractions of the stage, fast swipes filled in. */
export function drag(stage, {down, move, up}) {
  let finger = null, box, last
  const at = e => [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height]
  stage.onpointerdown = e => {
    if (finger !== null) return
    e.preventDefault()
    finger = e.pointerId
    try { stage.setPointerCapture(finger) } catch { /* pointer already gone */ }
    box = stage.getBoundingClientRect()
    down(last = at(e))
  }
  stage.onpointermove = e => {
    if (e.pointerId !== finger) return
    const p = at(e), steps = Math.max(1, Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) / 0.02))
    for (let i = 1; i <= steps; i++) move([last[0] + (p[0] - last[0]) * i / steps, last[1] + (p[1] - last[1]) * i / steps], i === steps)
    last = p
  }
  stage.onpointerup = stage.onpointercancel = e => { if (e.pointerId === finger) { finger = null; up(e.type === 'pointerup') } }
}
