import { addPing, estimateOffset, toPing, type Ping } from '../src/sync/clock.ts'
import { initialController, step } from '../src/sync/controller.ts'

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export type Net = { oneWay: number; jitter: number; loss: number; skew: number }
export type Phone = { net: Net; nearLag: number; farLag: number; seekJitter: number; nudgeCost: number; joinAt?: number; stallAt?: number[]; slowUntil?: number }

// Runs one phone in 5ms ticks of true time; returns its true playback error per tick and its actions.
export function runPhone(phone: Phone, seed: number, durationMs: number) {
  const rand = rng(seed)
  const localSkew = (rand() - 0.5) * 1e7
  const drift = 1 + (rand() - 0.5) * 1e-4
  const local = (t: number) => t * drift + localSkew
  const leg = (extra: number) => phone.net.oneWay + extra + -Math.log(1 - rand()) * phone.net.jitter

  let pings: Ping[] = []
  let arrivals: { at: number; ping: Ping }[] = []
  let ctl = initialController
  const joinAt = phone.joinAt ?? 0 // how far into the song everyone else already is
  let pos = 0, rate = 1, frozenUntil = 800
  let queue: { at: number; run: () => void }[] = []
  const errors: number[] = []
  const actions: { t: number; type: string }[] = []

  for (let t = 0; t < durationMs; t += 5) {
    if (t % (t < 3000 ? 150 : 1000) === 0 && rand() > phone.net.loss) {
      const reached = t + leg(phone.net.skew), back = reached + leg(0)
      arrivals.push({ at: back, ping: toPing(local(t), reached, local(back)) })
    }
    if (arrivals.some((a) => a.at <= t)) {
      arrivals.filter((a) => a.at <= t).forEach((a) => (pings = addPing(pings, a.ping)))
      arrivals = arrivals.filter((a) => a.at > t)
    }
    if (queue.some((q) => q.at <= t)) {
      queue.filter((q) => q.at <= t).forEach((q) => q.run())
      queue = queue.filter((q) => q.at > t)
    }
    if (phone.stallAt?.includes(t)) frozenUntil = t + 1500
    const playing = t >= frozenUntil
    if (playing) pos += 5 * rate

    const est = t % 100 === 0 ? estimateOffset(pings) : null
    if (est) {
      const target = local(t) + est.offset + joinAt
      const [next, action] = step(ctl, { now: local(t), position: pos + (rand() - 0.5) * 2, target, playing })
      ctl = next
      if (action.type !== 'none') actions.push({ t, type: action.type })
      if (action.type === 'seek') queue.push({ at: t + 20, run: () => {
        const lag = Math.abs(action.to - pos) > 10_000 ? phone.farLag : phone.nearLag
        pos = action.to; rate = 1; frozenUntil = t + lag * (1 + (rand() - 0.5) * phone.seekJitter) + (t < (phone.slowUntil ?? 0) ? 3000 : 0)
      } })
      if (action.type === 'rate') queue.push(
        { at: t + 20 + rand() * 15, run: () => (rate = action.rate) },
        { at: t + action.forMs + 20 + rand() * 15, run: () => { rate = 1; pos -= phone.nudgeCost * (0.9 + rand() * 0.2) } },
      )
    }
    errors.push(pos - t - joinAt)
  }
  return { errors, actions }
}
