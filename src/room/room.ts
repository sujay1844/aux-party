// The room lives only on the host's device. Guests send requests; every rule is enforced here.
export type Song = { id: string; videoId: string; title: string; addedBy: string; voters: string[] }
export type Timeline = { videoId: string; title: string; position: number; at: number; playing: boolean }
export type Room = { queue: Song[]; now: Timeline | null; guests: Record<string, string> }

export type SongView = { id: string; videoId: string; title: string; addedBy: string; votes: number; voted: boolean }
export type RoomView = { queue: SongView[]; now: Timeline | null; guests: string[] }

export type GuestRequest =
  | { type: 'hello'; name: string }
  | { type: 'add'; videoId: string; title: string }
  | { type: 'vote'; songId: string; on: boolean }

const MAX_QUEUE = 100
const MAX_WAITING_PER_GUEST = 5
const VIDEO_ID = /^[\w-]{11}$/

export const emptyRoom: Room = { queue: [], now: null, guests: {} }

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

// Guests are other people's browsers, so nothing they send is assumed to have the right shape.
export function parseRequest(raw: unknown): GuestRequest | null {
  if (typeof raw !== 'object' || raw === null) return null
  const m = raw as Record<string, unknown>
  if (m.type === 'hello') return { type: 'hello', name: text(m.name, 24) || 'Guest' }
  if (m.type === 'add' && VIDEO_ID.test(text(m.videoId, 20)))
    return { type: 'add', videoId: text(m.videoId, 20), title: text(m.title, 120) || 'YouTube video' }
  if (m.type === 'vote' && typeof m.songId === 'string' && typeof m.on === 'boolean')
    return { type: 'vote', songId: m.songId, on: m.on }
  return null
}

export function handleRequest(room: Room, guestId: string, request: GuestRequest, newId: string): Room {
  if (request.type === 'hello') return { ...room, guests: { ...room.guests, [guestId]: request.name } }
  const name = room.guests[guestId]
  if (name === undefined) return room

  if (request.type === 'vote') {
    return {
      ...room,
      queue: room.queue.map((song) => {
        if (song.id !== request.songId) return song
        const others = song.voters.filter((v) => v !== guestId)
        return { ...song, voters: request.on ? [...others, guestId] : others }
      }),
    }
  }

  const existing = room.queue.find((s) => s.videoId === request.videoId)
  if (existing) return handleRequest(room, guestId, { type: 'vote', songId: existing.id, on: true }, newId)
  const waiting = room.queue.filter((s) => s.voters[0] === guestId && s.addedBy === name).length
  if (room.queue.length >= MAX_QUEUE || waiting >= MAX_WAITING_PER_GUEST) return room
  const song = { id: newId, videoId: request.videoId, title: request.title, addedBy: name, voters: [guestId] }
  return { ...room, queue: [...room.queue, song] }
}

export function leave(room: Room, guestId: string): Room {
  const { [guestId]: _, ...guests } = room.guests
  return { ...room, guests }
}

export const ranked = (room: Room): Song[] => [...room.queue].sort((a, b) => b.voters.length - a.voters.length)

export const removeSong = (room: Room, songId: string): Room => ({ ...room, queue: room.queue.filter((s) => s.id !== songId) })

export function playSong(room: Room, songId: string, startsAt: number): Room {
  const song = room.queue.find((s) => s.id === songId)
  if (!song) return room
  const now = { videoId: song.videoId, title: song.title, position: 0, at: startsAt, playing: true }
  return { ...removeSong(room, songId), now }
}

export const positionAt = (now: Timeline, hostTime: number): number =>
  now.playing ? now.position + (hostTime - now.at) : now.position

export function setPlaying(room: Room, playing: boolean, hostTime: number): Room {
  if (!room.now || room.now.playing === playing) return room
  return { ...room, now: { ...room.now, playing, position: Math.max(0, positionAt(room.now, hostTime)), at: hostTime } }
}

// Guests see vote counts, never each other's ids, so nobody can vote as someone else.
export const viewFor = (room: Room, guestId: string): RoomView => ({
  queue: ranked(room).map(({ voters, ...song }) => ({ ...song, votes: voters.length, voted: voters.includes(guestId) })),
  now: room.now,
  guests: Object.values(room.guests),
})
