import { useEffect, useState, type FormEvent } from 'react'
import { cleanCode, CODE_LENGTH, newCode } from '../net/protocol.ts'
import { GuestRoom } from './GuestRoom.tsx'
import { HostRoom } from './HostRoom.tsx'

const HOSTING = 'aux-hosting'
const codeInUrl = () => cleanCode(location.hash.slice(1))

export function App() {
  const [hosting, setHosting] = useState(() => sessionStorage.getItem(HOSTING))
  const [invited, setInvited] = useState(codeInUrl)
  const [guest, setGuest] = useState<{ code: string; name: string } | null>(null)

  useEffect(() => {
    const onHash = () => { setInvited(codeInUrl()); setGuest(null) }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  const host = () => { const code = newCode(); sessionStorage.setItem(HOSTING, code); setHosting(code) }
  const stopHosting = () => { sessionStorage.removeItem(HOSTING); setHosting(null) }

  if (hosting) return <HostRoom code={hosting} onClose={stopHosting} />
  if (guest) return <GuestRoom {...guest} onLeave={() => setGuest(null)} />
  return <Home invited={invited} onHost={host} onJoin={(code, name) => setGuest({ code, name })} />
}

function Home({ invited, onHost, onJoin }: { invited: string; onHost: () => void; onJoin: (code: string, name: string) => void }) {
  const [code, setCode] = useState(invited)
  const [name, setName] = useState(() => localStorage.getItem('aux-name') ?? '')
  useEffect(() => setCode(invited), [invited])

  const join = (e: FormEvent) => {
    e.preventDefault()
    localStorage.setItem('aux-name', name.trim())
    onJoin(code, name.trim() || 'Guest')
  }

  return (
    <main className="home">
      <h1>One song.<br />Every phone.</h1>
      <form onSubmit={join} className="join">
        <label>Room code
          <input className="code-input" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="·····" autoCapitalize="characters" autoComplete="off" spellCheck={false} />
        </label>
        <label>Your name
          <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="So people know who queued it" autoComplete="nickname" />
        </label>
        <button className="primary" disabled={code.length !== CODE_LENGTH}>Join the party</button>
      </form>
      {!invited && <p className="host-line">Throwing the party? <button className="link" onClick={onHost}>Host a room</button></p>}
      <a className="source" href="https://github.com/sujay1844/aux-party" target="_blank" rel="noopener" aria-label="View on GitHub (opens in a new tab)">
        <svg viewBox="0 0 16 16" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" /></svg>
        View on GitHub
      </a>
    </main>
  )
}
