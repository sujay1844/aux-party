export type YTPlayer = {
  loadVideoById(o: { videoId: string; startSeconds: number }): void
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  setPlaybackRate(rate: number): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  setVolume(volume: number): void
  mute(): void
  unMute(): void
  destroy(): void
}
type YTApi = { Player: new (el: HTMLElement, options: object) => YTPlayer }
declare global {
  interface Window { YT?: YTApi; onYouTubeIframeAPIReady?: () => void }
}

export const STATE = { ended: 0, playing: 1, paused: 2, buffering: 3 }

let api: Promise<YTApi> | null = null
const loadApi = () =>
  (api ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!)
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => { api = null; reject(new Error('Could not reach YouTube')) }
    document.head.append(script)
  }))

export async function createPlayer(el: HTMLElement, onError: (code: number) => void): Promise<YTPlayer> {
  const YT = await loadApi()
  return new Promise((resolve) => {
    const player: YTPlayer = new YT.Player(el, {
      width: '100%', height: '100%',
      playerVars: { playsinline: 1, rel: 0, origin: location.origin },
      events: { onReady: () => resolve(player), onError: (e: { data: number }) => onError(e.data) },
    })
  })
}
