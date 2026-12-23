// Usage: node tools/build-words.mjs enable1.txt count_1w.txt blocklist.txt
// words.txt  = every playable word (ENABLE, public domain), 3-16 letters.
// common.txt = the 4+ letter words people actually know; boards are built from these.
// unzip.txt  = familiar words with one possible order, for Unzip.
// thaw.txt   = very familiar words, for the anagrams that break you out of a freeze.
import {readFileSync, writeFileSync} from 'node:fs'
const [, , enable, freq, block] = process.argv
const lines = f => readFileSync(f, 'utf8').split(/\r?\n/).filter(Boolean)
const words = lines(enable).filter(w => /^[a-z]{3,16}$/.test(w))
const set = new Set(words)
const bad = lines(block).filter(w => /^[a-z]{4,}$/.test(w))
const clean = w => !bad.some(b => w === b || w === b + 's' || w === b + 'es')
const common = lines(freq).slice(0, 45000).map(l => l.split('\t')[0])
  .filter(w => set.has(w) && w.length >= 4 && w.length <= 9 && clean(w))
const thaw = common.slice(0, 3200).filter(w => w.length <= 7)
writeFileSync('data/thaw.txt', thaw.sort().join('\n'))
// One possible order only: no repeated letters, and no other word uses the same ones.
const key = w => [...w].sort().join(''), uses = new Map()
for (const w of words) uses.set(key(w), (uses.get(key(w)) ?? 0) + 1)
const skip = new Set(lines('tools/unzip-skip.txt')) // names, jargon and the like, picked out by hand
const unzip = common.filter((w, i) => !skip.has(w) && ({6: 9000, 8: 13000, 9: 18000})[w.length] > i && new Set(w).size === w.length && uses.get(key(w)) === 1)
writeFileSync('data/unzip.txt', unzip.sort().join('\n'))
writeFileSync('data/words.txt', words.join('\n'))
writeFileSync('data/common.txt', common.sort().join('\n'))
console.log({words: words.length, common: common.length, thaw: thaw.length, unzip: [6, 8, 9].map(n => unzip.filter(w => w.length === n).length)})
