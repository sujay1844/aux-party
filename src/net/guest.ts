import Peer, { type DataConnection } from 'peerjs'
import type { GuestRequest, RoomView } from '../room/room.ts'
import { addPing, estimateOffset, toPing, type Ping } from '../sync/clock.ts'
import { peerIdFor, type SearchResult, type ToGuest, type ToHost } from './protocol.ts'

export type GuestSnapshot = { view: RoomView | null; canSearch: boolean; results: SearchResult[]; link: 'connecting' | 'open' | 'lost'; missing: boolean; blocked: boolean }

const FAST_PINGS = 20
const SILENT_MS = 6000
const CONNECT_MS = 8000
const RETRY_MS = 1500

function guestId() {
  const saved = localStorage.getItem('aux-guest-id')
  if (saved) return saved
  const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
  localStorage.setItem('aux-guest-id', id)
  return id
}

export function createGuest(code: string, name: string, onChange: (s: GuestSnapshot) => void) {
  let snapshot: GuestSnapshot = { view: null, canSearch: false, results: [], link: 'connecting', missing: false, blocked: false }
  let pings: Ping[] = []
  let link: DataConnection | null = null
  let sent = 0
  let heardAt = performance.now()
  let closed = false
  let retry = 0
  let giveUp = 0

  const set = (patch: Partial<GuestSnapshot>) => onChange((snapshot = { ...snapshot, ...patch }))
  const send = (message: ToHost) => { if (link?.open) link.send(message) }

  let peer: Peer
  const reconnect = () => {
    if (closed || peer.destroyed) return
    clearTimeout(retry)
    retry = window.setTimeout(() => {
      if (peer.disconnected && !peer.destroyed) peer.reconnect()
      connect()
    }, RETRY_MS)
  }
  const connect = () => {
    if (closed || !peer.open) return reconnect()
    clearTimeout(retry)
    link?.removeAllListeners()
    link?.close()
    heardAt = performance.now()
    link = peer.connect(peerIdFor(code), { reliable: true, metadata: { guestId: guestId() } })
    // A firewall between two devices shows up as silence, not as an error.
    clearTimeout(giveUp)
    giveUp = window.setTimeout(() => { set({ blocked: !snapshot.missing }); connect() }, CONNECT_MS)
    link.on('open', () => { clearTimeout(giveUp); sent = 0; set({ link: 'open', missing: false, blocked: false }); send({ type: 'hello', name }) })
    link.on('data', (raw) => {
      const m = raw as ToGuest
      heardAt = performance.now()
      if (m.type === 'pong') pings = addPing(pings, toPing(m.sentAt, m.hostTime, performance.now()))
      if (m.type === 'room') set({ view: m.room, canSearch: m.canSearch })
      if (m.type === 'results') set({ results: m.results })
    })
    link.on('close', () => { set({ link: 'lost' }); reconnect() })
  }
  const start = () => {
    peer = new Peer()
    peer.on('open', connect)
    peer.on('error', (e) => { if (e.type === 'peer-unavailable') { clearTimeout(giveUp); set({ missing: true, blocked: false }) } reconnect() })
    // PeerJS gives up for good when its first attempt fails.
    peer.on('close', () => { if (!closed) setTimeout(() => !closed && start(), RETRY_MS) })
  }
  start()

  const pinger = setInterval(() => {
    sent++
    if (sent < FAST_PINGS || sent % 7 === 0) send({ type: 'ping', sentAt: performance.now() })
    if (snapshot.link === 'open' && performance.now() - heardAt > SILENT_MS) { set({ link: 'lost' }); connect() }
  }, 150)

  return {
    request: (r: GuestRequest) => send(r),
    search: (query: string) => send({ type: 'search', query }),
    hostTime: () => { const e = estimateOffset(pings); return e && performance.now() + e.offset },
    clockError: () => estimateOffset(pings)?.errorBound ?? null,
    close: () => { closed = true; clearInterval(pinger); clearTimeout(retry); clearTimeout(giveUp); peer.destroy() },
  }
}
export type Guest = ReturnType<typeof createGuest>
