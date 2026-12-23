// Peer-to-peer room. Players meet through public relays, then move to a direct WebRTC link
// as soon as one opens. If the network blocks that, they simply carry on over the relays.
import {joinRoom, qrcode} from '../vendor/p2p-2.js'
import {openRelays, RELAYS} from './relay.js'

const APP_ID = 'goldstraw-sixty-word-game-v7'
const ALPHABET = 'BCDFGHJKLMNPQRSTVWXYZ23456789' // no vowels or lookalikes
export const MAX_PLAYERS = 8

export const newCode = () =>
  [...crypto.getRandomValues(new Uint8Array(6))].map(n => ALPHABET[n % ALPHABET.length]).join('')
export const cleanCode = text => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
export const inviteLink = code => `${location.origin}${location.pathname}#${code}`

export function qrSvg(text) {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  return qr.createSvgTag({cellSize: 4, margin: 2, scalable: true})
}

// Our id for this tab. It survives a reload, and is the same on both kinds of link.
export const myId = sessionStorage.getItem('sixty-id') || crypto.randomUUID()
sessionStorage.setItem('sixty-id', myId)

const GONE_MS = 20_000 // silent this long on the relays, with no direct link, means gone

/**
 * handlers: onJoin(id), onLeave(id), onMessage(id, message), onTrouble(text), onPath()
 * send(message, {to, sure}): `sure` also sends over the relays, for messages that must
 * arrive even if a direct link has just died. Receivers must cope with duplicates.
 */
export function connect(code, handlers) {
  const peers = new Map() // id -> {user, heard, joined}; user is set while a direct link is up
  let room, action, live = true, hiddenAt = 0, lastHere = 0, reopening = Promise.resolve()

  function meet(id) {
    if (!peers.has(id)) {
      if (peers.size >= MAX_PLAYERS - 1) return null
      peers.set(id, {user: null, heard: 0, joined: false})
    }
    return peers.get(id)
  }
  function join(id) {
    const p = peers.get(id)
    if (p.joined) return
    p.joined = true
    handlers.onJoin(id)
  }
  function part(id) {
    const p = peers.get(id)
    peers.delete(id)
    if (p?.joined) handlers.onLeave(id)
  }

  // --- relays
  const relays = openRelays(`goldstraw-sixty-v7:${code}`, msg => {
    if (!live || !msg || typeof msg.f !== 'string' || msg.f === myId) return
    if (msg.k === 'bye') return part(msg.f)
    const known = peers.get(msg.f)?.joined, p = meet(msg.f)
    if (!p) return
    p.heard = Date.now()
    if (!known) here() // answer a newcomer now rather than at the next beat
    join(msg.f)
    if (msg.m && (!msg.to || msg.to.includes(myId))) handlers.onMessage(msg.f, msg.m)
  })
  relays.onopen = () => here()
  function here() {
    if (!live || Date.now() - lastHere < 300) return
    lastHere = Date.now()
    relays.send({f: myId, k: 'here'})
  }
  const beat = setInterval(() => {
    const now = Date.now()
    for (const [id, p] of [...peers]) if (!p.user && now - p.heard > GONE_MS) part(id)
    const allDirect = peers.size && [...peers.values()].every(p => p.user)
    if (now - lastHere > (allDirect ? 12_000 : 4000)) here()
  }, 1000)
  const blocked = setTimeout(() => {
    if (!relays.connected && !peers.size) handlers.onTrouble('This network seems to be blocking the game. Try mobile data or a phone hotspot.')
  }, 9000)

  // --- direct links
  function openRoom() {
    const mine = room = joinRoom({appId: APP_ID, maxUsers: MAX_PLAYERS, relayConfig: {urls: RELAYS}}, code)
    const current = fn => (...args) => { if (room === mine && live) fn(...args) }
    action = mine.makeAction('m')
    mine.onUserJoin(current(({userId}) => deliver([userId], null)))
    action.onMessage(current((data, {userId}) => {
      if (typeof data?.f !== 'string' || data.f === myId) return
      const p = meet(data.f)
      if (!p) return
      const fresh = p.user !== userId
      p.user = userId
      join(data.f)
      if (fresh) handlers.onPath?.()
      if (data.m) handlers.onMessage(data.f, data.m)
    }))
    mine.onUserLeave(current(({userId}) => {
      for (const p of peers.values()) if (p.user === userId) {
        p.user = null
        p.heard = Date.now() - GONE_MS + 8000 // they have 8 seconds to turn up on the relays
        here()
        handlers.onPath?.()
      }
    }))
    mine.onError(current(e => {
      console.warn('direct link', e.code, e.message)
      if (e.code === 'room-full') handlers.onTrouble('That room is full.')
    }))
  }
  function deliver(users, message) {
    const target = Object.entries(room?.getPeers() ?? {}).filter(([, p]) => users.includes(p.userId)).map(([id]) => id)
    if (target.length) Promise.resolve(action.send({f: myId, m: message}, {target})).catch(e => console.warn('send failed', e))
  }

  // Relays dislike floods, so rapid score updates are merged. Only the latest one matters.
  let scoreTimer = null, latest = null
  function viaRelay(message, to) {
    if (message.t !== 'score' && message.t !== 'prog') return relays.send({f: myId, to, m: message})
    latest = {f: myId, to, m: message}
    scoreTimer ??= setTimeout(() => { scoreTimer = null; if (live) relays.send(latest) }, 400)
  }

  // Phones freeze a page while you're off sending the invite, so check in on return.
  const visibility = () => {
    if (document.hidden) { hiddenAt = Date.now(); return }
    if (!live || Date.now() - hiddenAt < 4000) return
    relays.refresh()
    if ([...peers.values()].some(p => p.user)) return
    const old = room
    room = null
    reopening = reopening.then(() => old?.leave()).catch(() => {}).then(() => { if (live) openRoom() })
  }
  document.addEventListener('visibilitychange', visibility)
  try { openRoom() } catch (e) { console.warn('no direct links here', e) }

  return {
    isDirect: id => !!peers.get(id)?.user,
    send(message, {to, sure} = {}) {
      const list = [...peers].filter(([id]) => !to || id === to)
      const direct = list.filter(([, p]) => p.user), rest = list.filter(([, p]) => sure || !p.user)
      if (direct.length) deliver(direct.map(([, p]) => p.user), message)
      if (rest.length) viaRelay(message, rest.map(([id]) => id))
    },
    leave() {
      if (!live) return
      live = false
      clearInterval(beat); clearTimeout(blocked); clearTimeout(scoreTimer)
      document.removeEventListener('visibilitychange', visibility)
      relays.send({f: myId, k: 'bye'}).catch(() => {}).then(() => setTimeout(() => relays.close(), 500))
      reopening.then(() => room?.leave()).catch(() => {})
    }
  }
}
