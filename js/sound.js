// Tiny synth, so there are no audio files to load. Phones only allow sound after a tap.
let ctx, muted = localStorage.getItem('sixty-muted') === '1'
export const isMuted = () => muted
export const setMuted = m => { muted = m; localStorage.setItem('sixty-muted', m ? '1' : '0') }
export function unlock() {
  try { ctx ??= new AudioContext(); if (ctx.state !== 'running') ctx.resume() } catch { /* silent */ }
}
function note(freq, at = 0, length = 0.12, type = 'triangle', volume = 0.13) {
  if (muted || !ctx || ctx.state !== 'running') return
  const t = ctx.currentTime + at, osc = ctx.createOscillator(), gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(volume, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + length)
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36]
const pitch = i => 330 * 2 ** (SCALE[Math.min(i, 15)] / 12)
const buzz = pattern => { if (!muted) navigator.vibrate?.(pattern) } // Android only; iPhones ignore it
export const sfx = {
  tile: n => { note(pitch(n - 1), 0, 0.07); buzz(6) },
  step: n => { note(262 * 2 ** (SCALE[n % 11] / 12), 0, 0.06, 'sine', 0.1); buzz(5) },
  reach: n => { note(pitch(n + 1), 0, 0.22); note(pitch(n + 3), 0.05, 0.22); buzz(18) },
  snap: () => { note(784, 0, 0.09); buzz(12) },
  place: () => { note(392, 0, 0.1); note(587, 0.05, 0.16); buzz(20) },
  bump: () => { note(120, 0, 0.09, 'sine', 0.2); buzz(14) },
  good: n => { for (let i = 0; i < Math.min(n - 1, 7); i++) note(pitch(i + 2), i * 0.055, 0.2); buzz(25) },
  bad: () => note(150, 0, 0.12, 'sawtooth', 0.05),
  tick: () => note(880, 0, 0.05, 'square', 0.04),
  count: last => note(last ? 880 : 440, 0, last ? 0.35 : 0.15),
  offer: () => [0, 7, 12].forEach((s, i) => note(660 * 2 ** (s / 12), i * 0.07, 0.15)),
  power: () => { [0, 4, 7, 12].forEach((s, i) => note(523 * 2 ** (s / 12), i * 0.05, 0.25)); buzz(30) },
  hit: () => { [0, -3, -7].forEach((s, i) => note(220 * 2 ** (s / 12), i * 0.08, 0.25, 'sawtooth', 0.07)); buzz([40, 40, 80]) },
  win: () => [0, 4, 7, 12, 16].forEach((s, i) => note(523 * 2 ** (s / 12), 0.5 + i * 0.09, 0.35)),
  end: () => [12, 7, 4, 0].forEach((s, i) => note(440 * 2 ** (s / 12), i * 0.12, 0.3))
}
