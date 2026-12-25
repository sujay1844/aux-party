import { useEffect, useRef, useState } from 'react'
import { follow, type Follow, type SyncStatus } from '../player/follow.ts'
import { createPlayer, STATE, type YTPlayer } from '../player/youtube.ts'

const BLOCKED: Record<number, string> = { 100: 'This video was removed.', 101: 'This video can’t be played outside YouTube.', 150: 'This video can’t be played outside YouTube.' }

type Props = { read: () => Follow; volume: number; onDuration?: (ms: number) => void; onFailed?: () => void }

export function SyncedPlayer({ read, volume, onDuration, onFailed }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const latest = useRef({ read, onDuration, onFailed })
  latest.current = { read, onDuration, onFailed }
  const [status, setStatus] = useState<SyncStatus>('waiting')
  const [error, setError] = useState(0)
  const [problem, setProblem] = useState('')
  const [needsTap, setNeedsTap] = useState(false)

  useEffect(() => {
    let stop = () => {}
    let gone = false
    let silentSince = 0
    const mount = document.createElement('div')
    box.current!.append(mount)
    createPlayer(mount, (code) => { setProblem(BLOCKED[code] ?? 'YouTube couldn’t play this video.'); latest.current.onFailed?.() }).then(
      (p) => {
        if (gone) return p.destroy()
        player.current = p
        stop = follow(p, () => latest.current.read(), (s, ms) => {
          setStatus(s)
          setError(Math.round(ms))
          const state = p.getPlayerState()
          if (state === STATE.playing) setProblem('')
          silentSince = s === 'syncing' && state !== STATE.playing ? silentSince || performance.now() : 0
          setNeedsTap(silentSince > 0 && performance.now() - silentSince > 5000)
          const duration = p.getDuration()
          if (duration > 0) latest.current.onDuration?.(duration * 1000)
        })
      },
      (e: Error) => setProblem(e.message),
    )
    return () => { gone = true; stop(); player.current?.destroy(); player.current = null; box.current?.replaceChildren() }
  }, [])

  useEffect(() => { player.current?.setVolume(volume) }, [volume, status])

  const label = { waiting: 'Waiting for the next song', syncing: 'Getting in time…', synced: `In time, ${Math.abs(error)} ms off` }[status]
  return (
    <section className="player">
      <div className="video" ref={box} />
      <p className={`sync ${status}`} role="status">{problem || (needsTap ? 'No sound yet? Tap play on the video.' : label)}</p>
    </section>
  )
}
