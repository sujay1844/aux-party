import Peer, { type DataConnection } from 'peerjs'
import { emptyRoom, handleRequest, leave, parseRequest, playSong, positionAt, ranked, removeSong, setPlaying, viewFor, type GuestRequest, type Room, type RoomView } from '../room/room.ts'
import { peerIdFor, type SearchResult, type ToGuest } from './protocol.ts'
import { search } from './search.ts'

export const HOST_ID = 'host'
const START_DELAY_MS = 2500
const SEARCH_GAP_MS = 2000
const REOPEN_MS = 2000
const saveKey = (code: string) => `aux-room-${code}`

export type HostSnapshot = { view: RoomView; nextId: string | null; autoplay: boolean; online: boolean; error: string | null }

export const hostNow = () => performance.timeOrigin + performance.now()

function restore(code: string): Room {
  const saved = localStorage.getItem(saveKey(code))
  return saved ? { ...(JSON.parse(saved) as Room), guests: {} } : emptyRoom
}

export function createHost(code: string, getApiKey: () => string, onChange: (s: HostSnapshot) => void) {
  let room = handleRequest(restore(code), HOST_ID, { type: 'hello', name: 'Host' }, '')
  let nextId: string | null = null
  let autoplay = true
  let online = false
  let error: string | null = null
  let over = false
  const links = new Map<string, DataConnection>()
  const lastSearch = new Map<string, number>()

  const publish = () => {
    if (over) return
    localStorage.setItem(saveKey(code), JSON.stringify(room))
    for (const [id, link] of links) if (link.open) send(link, { type: 'room', room: viewFor(room, id), canSearch: !!getApiKey() })
    onChange({ view: viewFor(room, HOST_ID), nextId, autoplay, online, error })
  }
  const send = (link: DataConnection, message: ToGuest) => link.send(message)
  const update = (next: Room) => {
    if (next === room) return
    room = next
    if (nextId && !room.queue.some((s) => s.id === nextId)) nextId = null
    publish()
  }
  const request = (guestId: string, r: GuestRequest) => update(handleRequest(room, guestId, r, crypto.getRandomValues(new Uint32Array(2)).join('-')))

  let peer: Peer
  const openRoom = () => {
    peer = new Peer(peerIdFor(code))
    peer.on('open', () => { online = true; error = null; publish() })
    peer.on('disconnected', () => { online = false; publish(); setTimeout(() => !peer.destroyed && peer.reconnect(), REOPEN_MS) })
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') error = 'This room is already open in another tab.'
      else if (!online) error = 'Cannot reach the connection service. Retrying…'
      publish()
    })
    peer.on('connection', (link) => {
      const guestId = typeof link.metadata?.guestId === 'string' ? link.metadata.guestId.slice(0, 64) : ''
      if (!guestId || guestId === HOST_ID) return link.close()
      link.on('open', () => { links.get(guestId)?.close(); links.set(guestId, link) })
      link.on('data', async (raw) => {
        const m = raw as { type?: unknown; sentAt?: unknown; query?: unknown } | null
        if (m?.type === 'ping' && typeof m.sentAt === 'number') return send(link, { type: 'pong', sentAt: m.sentAt, hostTime: hostNow() })
        if (m?.type === 'search' && typeof m.query === 'string') {
          if (!getApiKey() || hostNow() - (lastSearch.get(guestId) ?? 0) < SEARCH_GAP_MS) return
          lastSearch.set(guestId, hostNow())
          const query = m.query.slice(0, 80)
          return send(link, { type: 'results', query, results: await search(getApiKey(), query) })
        }
        const parsed = parseRequest(raw)
        if (parsed) request(guestId, parsed)
      })
      link.on('close', () => { if (links.get(guestId) === link) { links.delete(guestId); update(leave(room, guestId)) } })
    })
    // PeerJS gives up for good when its first attempt fails, for example while a reloaded page's old connection lingers.
    peer.on('close', () => { if (!over) setTimeout(() => !over && openRoom(), REOPEN_MS) })
  }
  openRoom()

  const play = (songId: string) => { nextId = null; update(playSong(room, songId, hostNow() + START_DELAY_MS)) }

  return {
    request: (r: GuestRequest) => request(HOST_ID, r),
    search: (query: string): Promise<SearchResult[]> => search(getApiKey(), query),
    play,
    remove: (songId: string) => update(removeSong(room, songId)),
    chooseNext: (songId: string) => { nextId = nextId === songId ? null : songId; publish() },
    setAutoplay: (on: boolean) => { autoplay = on; publish() },
    setPlaying: (on: boolean) => update(setPlaying(room, on, hostNow())),
    refresh: publish,
    // The host's pick wins; the top vote only fills silence.
    finished: () => {
      const next = nextId ?? (autoplay ? ranked(room)[0]?.id : undefined)
      if (next) return play(next)
      update({ ...room, now: null })
    },
    position: () => (room.now ? positionAt(room.now, hostNow()) : 0),
    close: () => { over = true; peer.destroy() },
    end: () => { over = true; localStorage.removeItem(saveKey(code)) },
  }
}
export type Host = ReturnType<typeof createHost>
