// Decides how to pull one player onto the shared timeline. Small errors are absorbed with a
// 5% speed change (the finest step YouTube honours); large ones need a seek, whose lag is learned.
export const IN_SYNC_MS = 12
const SEEK_ABOVE_MS = 300
const NUDGE = 0.05
const COARSE_NUDGE = 0.25
const SETTLE_MS = 700
const MAX_SEEKS_IN_A_ROW = 3

export type ControllerState = { seekLag: number; seeks: number; pendingSeek: boolean; busyUntil: number }
export type Action =
  | { type: 'none' }
  | { type: 'rate'; rate: number; forMs: number }
  | { type: 'seek'; to: number }

export const initialController: ControllerState = { seekLag: 350, seeks: 0, pendingSeek: false, busyUntil: -Infinity }

const none: Action = { type: 'none' }

// `position` and `target` are in ms and must be read at the same instant `now`.
export function step(
  state: ControllerState,
  { now, position, target, playing }: { now: number; position: number; target: number; playing: boolean },
): [ControllerState, Action] {
  if (!playing || now < state.busyUntil) return [state, none]

  const error = position - target
  const size = Math.abs(error)
  const learned = state.pendingSeek
    ? { ...state, pendingSeek: false, seekLag: Math.min(5000, Math.max(0, state.seekLag - error * 0.7)) }
    : state

  if (size <= IN_SYNC_MS) return [{ ...learned, seeks: 0 }, none]

  if (size > SEEK_ABOVE_MS && (learned.seeks < MAX_SEEKS_IN_A_ROW || size > 4000)) {
    return [
      { ...learned, seeks: learned.seeks + 1, pendingSeek: true, busyUntil: now + learned.seekLag + SETTLE_MS },
      { type: 'seek', to: target + learned.seekLag },
    ]
  }

  const amount = size > SEEK_ABOVE_MS ? COARSE_NUDGE : NUDGE
  const forMs = size / amount
  return [
    { ...learned, busyUntil: now + forMs + SETTLE_MS },
    { type: 'rate', rate: error > 0 ? 1 - amount : 1 + amount, forMs },
  ]
}
