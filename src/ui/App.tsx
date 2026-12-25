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
    </main>
  )
}
