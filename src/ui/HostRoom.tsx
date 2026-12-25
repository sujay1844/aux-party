import QRCode from 'qrcode'
import { useEffect, useRef, useState } from 'react'
import { createHost, hostNow, type Host, type HostSnapshot } from '../net/host.ts'
import type { SearchResult } from '../net/protocol.ts'
import { AddSong } from './AddSong.tsx'
import { Tuning } from './GuestRoom.tsx'
import { useAwake, useSaved } from './hooks.ts'
import { Queue } from './Queue.tsx'
import { SyncedPlayer } from './SyncedPlayer.tsx'

const ONLY_THIS_DEVICE = ['localhost', '127.0.0.1'].includes(location.hostname)

export function HostRoom({ code, onClose }: { code: string; onClose: () => void }) {
  const host = useRef<Host | null>(null)
  const [room, setRoom] = useState<HostSnapshot | null>(null)
  const [results, setResults] = useState<SearchResult[]>([])
  const [apiKey, setApiKey] = useSaved('aux-youtube-key', '')
  const [trim, setTrim] = useSaved('aux-trim', '0')
  const [volume, setVolume] = useSaved('aux-volume', '100')
  const key = useRef(apiKey)
  key.current = apiKey
  useAwake()

  useEffect(() => {
    const h = createHost(code, () => key.current, setRoom)
    host.current = h
    return () => h.close()
  }, [code])
  useEffect(() => host.current?.refresh(), [apiKey])

  const now = room?.view.now ?? null
  const duration = useRef({ videoId: '', ms: 0 })
  const ended = () => { duration.current = { videoId: '', ms: 0 }; host.current?.finished() }

  useEffect(() => {
    const timer = setInterval(() => {
      const { videoId, ms } = duration.current
      if (now?.playing && videoId === now.videoId && (host.current?.position() ?? 0) > ms) ended()
    }, 250)
    return () => clearInterval(timer)
  }, [now])

  const h = host.current
  const link = `${location.origin}${location.pathname}#${code}`
  return (
    <main className="host">
      <aside className="invite">
        <Qr link={link} />
        <p className="big-code">{code}</p>
        <p className="where">{location.host}</p>
        <p className="people">{room ? room.view.guests.join(', ') : ''}</p>
        <button className="link" onClick={() => { host.current?.end(); onClose() }}>End party</button>
      </aside>
      <div className="deck">
        {(room?.error || (room && !room.online)) && <p className="banner" role="status">{room.error ?? 'Opening the room…'}</p>}
        {ONLY_THIS_DEVICE && <p className="tip">Phones can’t open {location.hostname}. Use this computer’s Wi-Fi address instead, so the QR code works.</p>}
        <SyncedPlayer
          read={() => ({ now, hostTime: hostNow(), trim: Number(trim) })} volume={Number(volume)}
          onDuration={(ms) => { if (now && (host.current?.position() ?? 0) > 1500) duration.current = { videoId: now.videoId, ms } }}
          onFailed={ended}
        />
        <div className="transport">
          <h2>{now?.title ?? 'Pick the first song'}</h2>
          {now && <button onClick={() => h?.setPlaying(!now.playing)}>{now.playing ? 'Pause' : 'Resume'}</button>}
          {now && <button onClick={ended}>Skip</button>}
        </div>
        <Tuning trim={trim} setTrim={setTrim} volume={volume} setVolume={setVolume} />
      </div>
      <div className="requests">
        <AddSong canSearch={!!apiKey} results={results} onSearch={(q) => h?.search(q).then(setResults)} onAdd={(videoId, title) => h?.request({ type: 'add', videoId, title })} />
        <Queue
          songs={room?.view.queue ?? []} nextId={room?.nextId} empty="Requests show up here, most votes first."
          onVote={(s) => h?.request({ type: 'vote', songId: s.id, on: !s.voted })}
          actions={(s) => (
            <span className="actions">
              <button className="primary" onClick={() => h?.play(s.id)}>Play</button>
              <button aria-pressed={room?.nextId === s.id} onClick={() => h?.chooseNext(s.id)}>Next</button>
              <button aria-label={`Remove ${s.title}`} onClick={() => h?.remove(s.id)}>✕</button>
            </span>
          )}
        />
        <label className="check"><input type="checkbox" checked={room?.autoplay ?? true} onChange={(e) => h?.setAutoplay(e.target.checked)} />If I haven’t picked, play the top vote</label>
        <details className="tuning">
          <summary>Search inside Aux (optional)</summary>
          <label>YouTube Data API key<input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value.trim())} autoComplete="off" /></label>
          <p>It stays on this device and guests never see it. Google allows about 100 searches a day. Without one, song names open in YouTube and people paste the link back.</p>
        </details>
      </div>
    </main>
  )
}

function Qr({ link }: { link: string }) {
  const [svg, setSvg] = useState('')
  useEffect(() => { QRCode.toString(link, { type: 'svg', margin: 0, color: { dark: '#10211f', light: '#0000' } }).then(setSvg) }, [link])
  return <div className="qr" role="img" aria-label={`QR code for ${link}`} dangerouslySetInnerHTML={{ __html: svg }} />
}
