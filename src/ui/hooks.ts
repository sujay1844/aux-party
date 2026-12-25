import { useEffect, useState } from 'react'

export function useSaved(key: string, fallback: string): [string, (v: string) => void] {
  const [value, setValue] = useState(() => localStorage.getItem(key) ?? fallback)
  return [value, (v) => { localStorage.setItem(key, v); setValue(v) }]
}

// Phones silence the page when the screen locks, so keep it awake while in a room.
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    const hold = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => (lock = l), () => {}) }
    hold()
    document.addEventListener('visibilitychange', hold)
    return () => { document.removeEventListener('visibilitychange', hold); lock?.release() }
  }, [])
}
