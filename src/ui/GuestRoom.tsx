import { useEffect, useRef, useState } from 'react'
import { createGuest, type Guest, type GuestSnapshot } from '../net/guest.ts'
import { AddSong } from './AddSong.tsx'
import { useAwake, useSaved } from './hooks.ts'
import { Queue } from './Queue.tsx'
import { SyncedPlayer } from './SyncedPlayer.tsx'

export function GuestRoom({ code, name, onLeave }: { code: string; name: string; onLeave: () => void }) {
  const guest = useRef<Guest | null>(null)
  const [room, setRoom] = useState<GuestSnapshot>({ view: null, canSearch: false, results: [], link: 'connecting', missing: false, blocked: false })
  const [trim, setTrim] = useSaved('aux-trim', '0')
  const [volume, setVolume] = useSaved('aux-volume', '100')
  useAwake()

  useEffect(() => {
    const g = createGuest(code, name, setRoom)
    guest.current = g
    return () => g.close()
  }, [code, name])

  const { view } = room
  return (
    <main className="guest">
      <header className="bar"><strong>{code}</strong><span>{view ? `${view.guests.length} here` : ''}</span><button className="link" onClick={onLeave}>Leave</button></header>
      {room.link !== 'open' && (
        <p className="banner" role="status">{bannerFor(room, code)}</p>
      )}
      <SyncedPlayer read={() => ({ now: view?.now ?? null, hostTime: guest.current?.hostTime() ?? null, trim: Number(trim) })} volume={Number(volume)} />
      <h2>{view?.now?.title ?? 'Nothing playing yet'}</h2>
      <AddSong canSearch={room.canSearch} results={room.results} onSearch={(q) => guest.current?.search(q)} onAdd={(videoId, title) => guest.current?.request({ type: 'add', videoId, title })} />
      <Queue songs={view?.queue ?? []} onVote={(s) => guest.current?.request({ type: 'vote', songId: s.id, on: !s.voted })} empty="The queue is empty. Add the first song." />
      <Tuning trim={trim} setTrim={setTrim} volume={volume} setVolume={setVolume} />
    </main>
  )
}

function bannerFor({ missing, blocked, link }: GuestSnapshot, code: string) {
  if (missing) return `No room called ${code} is open. Check the code with your host.`
  if (blocked) return 'Found the room, but this network is blocking the connection. Join the same Wi-Fi as the host. Still trying…'
  return link === 'lost' ? 'Lost the host. Reconnecting…' : 'Finding the party…'
}

type TuningProps = { trim: string; setTrim: (v: string) => void; volume: string; setVolume: (v: string) => void }
export function Tuning({ trim, setTrim, volume, setVolume }: TuningProps) {
  return (
    <details className="tuning">
      <summary>Sound on this device</summary>
      <label>Volume<input type="range" min="0" max="100" value={volume} onChange={(e) => setVolume(e.target.value)} /></label>
      <label>Timing <output>{Number(trim) > 0 ? '+' : ''}{trim} ms</output>
        <input type="range" min="-400" max="400" step="10" value={trim} onChange={(e) => setTrim(e.target.value)} />
      </label>
      <p>Hear an echo next to another device? Slide right if this one is late, left if it’s early. Bluetooth speakers usually need about +200.</p>
    </details>
  )
}
