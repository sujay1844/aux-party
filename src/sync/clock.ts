// Estimates the host's clock from ping round trips, trusting only the fastest ones:
// a slow reply was queued somewhere, and queueing is what makes the two legs unequal.
export type Ping = { offset: number; rtt: number; at: number }

const WINDOW_MS = 120_000
const MAX_PINGS = 60

export const toPing = (sentAt: number, hostTime: number, receivedAt: number): Ping => ({
  offset: hostTime - (sentAt + receivedAt) / 2,
  rtt: receivedAt - sentAt,
  at: receivedAt,
})

export const addPing = (pings: Ping[], ping: Ping): Ping[] =>
  [...pings.filter((p) => ping.at - p.at < WINDOW_MS), ping].slice(-MAX_PINGS)

export function estimateOffset(pings: Ping[]): { offset: number; errorBound: number } | null {
  if (pings.length < 3) return null
  const fastest = [...pings].sort((a, b) => a.rtt - b.rtt).slice(0, Math.max(3, Math.floor(pings.length / 5)))
  const offsets = fastest.map((p) => p.offset).sort((a, b) => a - b)
  return { offset: offsets[Math.floor(offsets.length / 2)], errorBound: fastest[0].rtt / 2 }
}
