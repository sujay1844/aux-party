import type { ReactNode } from 'react'
import type { SongView } from '../room/room.ts'

type Props = { songs: SongView[]; nextId?: string | null; onVote: (s: SongView) => void; actions?: (s: SongView) => ReactNode; empty: string }

export function Queue({ songs, nextId, onVote, actions, empty }: Props) {
  if (songs.length === 0) return <p className="empty">{empty}</p>
  return (
    <ol className="queue">
      {songs.map((s) => (
        <li key={s.id} className={s.id === nextId ? 'next' : ''}>
          <button className="vote" aria-pressed={s.voted} aria-label={`Vote for ${s.title}`} onClick={() => onVote(s)}><i>▲</i>{s.votes}</button>
          <img src={`https://i.ytimg.com/vi/${s.videoId}/default.jpg`} alt="" />
          <span className="song"><b>{s.title}</b><small>{s.id === nextId ? 'Playing next · ' : ''}{s.addedBy}</small></span>
          {actions?.(s)}
        </li>
      ))}
    </ol>
  )
}
