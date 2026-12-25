// Decides how to pull one player onto the shared timeline. Small errors are absorbed with a
// 5% speed change (the finest step YouTube honours); large ones need a seek, whose lag is learned.
// Seeks inside loaded video take ~70ms and the rest ~1100ms, so each kind learns its own lag.
export const IN_SYNC_MS = 12
const SEEK_ABOVE_MS = 300
const NUDGE = 0.05
const COARSE_NUDGE = 0.25
const SETTLE_MS = 700
const MAX_SEEKS_IN_A_ROW = 3
const NEAR_MS = 8000

type SeekKind = 'near' | 'far'
export type ControllerState = { lag: Record<SeekKind, number>; seeks: number; pending: SeekKind | null; busyUntil: number }
export type Action =
  | { type: 'none' }
  | { type: 'rate'; rate: number; forMs: number }
  | { type: 'seek'; to: number }

export const initialController: ControllerState = { lag: { near: 80, far: 1100 }, seeks: 0, pending: null, busyUntil: -Infinity }

const none: Action = { type: 'none' }

// `position` and `target` are in ms and must be read at the same instant `now`.
export function step(
  state: ControllerState,
  { now, position, target, playing }: { now: number; position: number; target: number; playing: boolean },
): [ControllerState, Action] {
  if (!playing || now < state.busyUntil) return [state, none]

  const error = position - target
  const size = Math.abs(error)
  const learned = state.pending
    ? { ...state, pending: null, lag: { ...state.lag, [state.pending]: Math.min(5000, Math.max(0, state.lag[state.pending] - error * 0.7)) } }
    : state

  if (size <= IN_SYNC_MS) return [{ ...learned, seeks: 0 }, none]

  if (size > SEEK_ABOVE_MS && (learned.seeks < MAX_SEEKS_IN_A_ROW || size > 4000)) {
    const kind = size > NEAR_MS ? 'far' : 'near'
    const lag = learned.lag[kind]
    return [
      { ...learned, seeks: learned.seeks + 1, pending: kind, busyUntil: now + lag + SETTLE_MS },
      { type: 'seek', to: target + lag },
    ]
  }

  const amount = size > SEEK_ABOVE_MS ? COARSE_NUDGE : NUDGE
  const forMs = size / amount
  return [
    { ...learned, busyUntil: now + forMs + SETTLE_MS },
    { type: 'rate', rate: error > 0 ? 1 - amount : 1 + amount, forMs },
  ]
}
