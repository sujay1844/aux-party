import { useState, type FormEvent } from 'react'
import type { SearchResult } from '../net/protocol.ts'
import { titleOf } from '../net/search.ts'
import { videoIdFrom } from '../room/youtube-link.ts'

type Props = { canSearch: boolean; results: SearchResult[]; onSearch: (q: string) => void; onAdd: (videoId: string, title: string) => void }

export function AddSong({ canSearch, results, onSearch, onAdd }: Props) {
  const [input, setInput] = useState('')
  const [note, setNote] = useState('')
  const [searched, setSearched] = useState(false)

  const isLink = /^https?:\/\//i.test(input.trim())
  const isName = !!input.trim() && !isLink && !videoIdFrom(input)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const videoId = videoIdFrom(input)
    if (isName && canSearch) { setSearched(true); setNote(''); return onSearch(input) }
    if (!videoId && isLink) return setNote('That isn’t a link to a YouTube video. In YouTube, tap Share, then Copy link.')
    if (!videoId) {
      window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(input.trim())}`, '_blank', 'noopener')
      setInput('')
      return setNote('Found it on YouTube? Tap Share, then Copy link, and paste it here.')
    }
    setNote('Adding…')
    const title = await titleOf(videoId).catch(() => null)
    if (!title) return setNote('YouTube won’t share that video. Try another version of it.')
    onAdd(videoId, title)
    setInput('')
    setNote(`Added ${title}`)
  }

  return (
    <section className="add">
      <form onSubmit={submit}>
        <input value={input} onChange={(e) => setInput(e.target.value)} aria-label="Add a song" placeholder="Song name or YouTube link" />
        <button disabled={!input.trim()}>{!isName ? 'Add' : canSearch ? 'Search' : 'Find on YouTube'}</button>
      </form>
      {note && <p className="note" role="status">{note}</p>}
      {searched && results.length > 0 && (
        <ul className="results">
          {results.map((r) => (
            <li key={r.videoId}>
              <img src={`https://i.ytimg.com/vi/${r.videoId}/default.jpg`} alt="" />
              <span><b>{r.title}</b><small>{r.channel}</small></span>
              <button onClick={() => { onAdd(r.videoId, r.title); setSearched(false); setInput(''); setNote(`Added ${r.title}`) }}>Add</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
