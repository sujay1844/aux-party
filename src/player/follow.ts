import { positionAt, type Timeline } from '../room/room.ts'
import { initialController, step } from '../sync/controller.ts'
import { STATE, type YTPlayer } from './youtube.ts'

const TICK_MS = 100
const SAFARI = /iPhone|iPad|iPod|^((?!chrome|android).)*safari/i.test(navigator.userAgent)
// What this device has learned about its own player, kept from song to song.
let learned = SAFARI
  ? { lag: { near: 185, far: 1800 }, nudgeCost: 160 }
  : { lag: initialController.lag, nudgeCost: initialController.nudgeCost }
export type Follow = { now: Timeline | null; hostTime: number | null; trim: number }
export type SyncStatus = 'waiting' | 'syncing' | 'synced'

// Keeps a player on the room's timeline until the returned function is called.
export function follow(player: YTPlayer, read: () => Follow, onStatus: (s: SyncStatus, errorMs: number) => void, log?: (line: string) => void): () => void {
  let controller = { ...initialController, ...learned }
  let loaded: string | null = null
  let rateTimer = 0

  const setRate = (rate: number, forMs: number) => {
    clearTimeout(rateTimer)
    player.setPlaybackRate(rate)
    rateTimer = window.setTimeout(() => player.setPlaybackRate(1), forMs)
  }

  const tick = () => {
    const { now, hostTime, trim } = read()
    if (!now || hostTime === null) {
      if (loaded) player.pauseVideo()
      loaded = null
      return onStatus('waiting', 0)
    }
    const target = positionAt(now, hostTime) + trim
    const state = player.getPlayerState()

    if (loaded !== now.videoId) {
      loaded = now.videoId
      const start = target > 0 ? target + learned.lag.far : 0
      controller = { ...initialController, ...learned, pending: start > 0 ? 'far' : null, busyUntil: performance.now() + 500 }
      player.loadVideoById({ videoId: now.videoId, startSeconds: Math.max(0, start / 1000) })
      return onStatus('syncing', 0)
    }
    if (!now.playing) {
      if (state === STATE.playing || state === STATE.buffering) player.pauseVideo()
      return onStatus('waiting', 0)
    }
    if (target < 0) {
      if (state === STATE.playing) { player.pauseVideo(); player.seekTo(0, true) }
      return onStatus('syncing', 0)
    }
    const over = player.getDuration() > 0 && target > player.getDuration() * 1000
    if (over) return onStatus('waiting', 0)
    if (state === STATE.paused || state === STATE.ended) player.playVideo()

    const [next, action] = step(controller, {
      now: performance.now(), position: player.getCurrentTime() * 1000, target, playing: state === STATE.playing,
    })
    controller = next
    learned = { lag: next.lag, nudgeCost: next.nudgeCost }
    if (action.type !== 'none') log?.(`${(performance.now() / 1000).toFixed(1)}s off ${Math.round(player.getCurrentTime() * 1000 - target)} ${action.type === 'rate' ? `x${action.rate} ${Math.round(action.forMs)}ms` : 'seek'} | near ${Math.round(next.lag.near)} far ${Math.round(next.lag.far)} cost ${Math.round(next.nudgeCost)}`)
    if (action.type === 'seek') { clearTimeout(rateTimer); player.setPlaybackRate(1); player.seekTo(action.to / 1000, true) }
    if (action.type === 'rate') setRate(action.rate, action.forMs)
    const error = player.getCurrentTime() * 1000 - target
    onStatus(state === STATE.playing && Math.abs(error) < 40 ? 'synced' : 'syncing', error)
  }

  const timer = setInterval(tick, TICK_MS)
  return () => { clearInterval(timer); clearTimeout(rateTimer) }
}
