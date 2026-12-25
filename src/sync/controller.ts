// Decides how to pull one player onto the shared timeline. Small errors are absorbed with a
// 5% speed change (the finest step YouTube honours); large ones need a seek, whose lag is learned.
// Changing speed also drops the player back by a fixed amount (~23ms in Chrome, ~160ms in Safari),
// learned the same way.
// Seeks inside loaded video take ~70ms and the rest ~1100ms, so each kind learns its own lag.
const IN_SYNC_MS = 12
// A correction is itself briefly audible, so a phone that has settled is left alone until it drifts this far.
const DRIFTED_MS = 20
const SEEK_ABOVE_MS = 300
const NUDGE = 0.05
const COARSE_NUDGE = 0.25
const SETTLE_MS = 700
const MAX_SEEKS_IN_A_ROW = 3
const NEAR_MS = 8000
const MIN_NUDGE_MS = 100
// Anything slower is a slow download, not the device's own lag.
const SLOWEST_SEEK_MS = { near: 400, far: 5000 }

type SeekKind = 'near' | 'far'
export type ControllerState = { lag: Record<SeekKind, number>; nudgeCost: number; seeks: number; pending: SeekKind | 'nudge' | null; settled: boolean; busyUntil: number }
export type Action =
  | { type: 'none' }
  | { type: 'rate'; rate: number; forMs: number }
  | { type: 'seek'; to: number }

export const initialController: ControllerState = { lag: { near: 80, far: 1100 }, nudgeCost: 20, seeks: 0, pending: null, settled: false, busyUntil: -Infinity }

const none: Action = { type: 'none' }

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value))

// Whatever error is left after a correction is how wrong the last estimate of its cost was.
function learn(state: ControllerState, error: number): ControllerState {
  const { pending, lag, nudgeCost } = state
  if (!pending) return state
  if (pending !== 'nudge') return { ...state, pending: null, lag: { ...lag, [pending]: clamp(lag[pending] - error * 0.7, SLOWEST_SEEK_MS[pending]) } }
  // A huge leftover means the player stalled meanwhile, which says nothing about the nudge.
  return { ...state, pending: null, nudgeCost: Math.abs(error) > 300 ? nudgeCost : clamp(nudgeCost - error * 0.8, 400) }
}

// `position` and `target` are in ms and must be read at the same instant `now`.
export function step(
  state: ControllerState,
  { now, position, target, playing }: { now: number; position: number; target: number; playing: boolean },
): [ControllerState, Action] {
  if (!playing || now < state.busyUntil) return [state, none]

  const error = position - target
  const size = Math.abs(error)
  const learned = learn(state, error)

  if (size <= (learned.settled ? DRIFTED_MS : IN_SYNC_MS)) return [{ ...learned, seeks: 0, settled: true }, none]

  if (size > SEEK_ABOVE_MS && (learned.seeks < MAX_SEEKS_IN_A_ROW || size > 4000)) {
    const kind = size > NEAR_MS ? 'far' : 'near'
    const lag = learned.lag[kind]
    return [
      { ...learned, settled: false, seeks: learned.seeks + 1, pending: kind, busyUntil: now + lag + SETTLE_MS },
      { type: 'seek', to: target + lag },
    ]
  }

  const amount = size > SEEK_ABOVE_MS ? COARSE_NUDGE : NUDGE
  const gain = learned.nudgeCost - error
  const forMs = Math.max(MIN_NUDGE_MS, Math.abs(gain) / amount)
  return [
    { ...learned, settled: false, pending: 'nudge', busyUntil: now + forMs + SETTLE_MS },
    { type: 'rate', rate: gain > 0 ? 1 + amount : 1 - amount, forMs },
  ]
}
