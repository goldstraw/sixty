// Shared by the puzzle makers. A grid square is one number: row * n + column.
export const SIZES = {small: 5, medium: 6, large: 7}
export const int = (n, rng) => Math.floor(rng() * n)
export const shuffled = (list, rng) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1, rng); [a[i], a[j]] = [a[j], a[i]] } return a }
export const beside = (a, b, n) => (Math.abs(a - b) === n) || (Math.abs(a - b) === 1 && Math.floor(a / n) === Math.floor(b / n))
export const around = n => Array.from({length: n * n}, (_, c) => [c - n, c + n, c - 1, c + 1].filter(d => d >= 0 && d < n * n && beside(c, d, n)))
export const wall = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`)

// For checking puzzles that arrive from someone else.
export const isCells = (v, n) => Array.isArray(v) && v.length > 1 && v.length <= n * n && v.every(c => Number.isInteger(c) && c >= 0 && c < n * n)
export const isPairs = (v, n) => Array.isArray(v) && v.length <= n * n * 2 && v.every(w => {
  const m = /^(\d+)-(\d+)$/.exec(w)
  return m && +m[2] < n ** 2 && beside(+m[1], +m[2], n)
})
