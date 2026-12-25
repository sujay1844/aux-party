import type { GuestRequest, RoomView } from '../room/room.ts'

export type SearchResult = { videoId: string; title: string; channel: string }
export type ToHost = GuestRequest | { type: 'ping'; sentAt: number } | { type: 'search'; query: string }
export type ToGuest =
  | { type: 'room'; room: RoomView; canSearch: boolean }
  | { type: 'pong'; sentAt: number; hostTime: number }
  | { type: 'results'; query: string; results: SearchResult[] }

// No 0/O/1/I/L: codes get read aloud over loud music.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'
export const CODE_LENGTH = 5
export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(CODE_LENGTH)), (n) => LETTERS[n % LETTERS.length]).join('')
export const cleanCode = (input: string) => input.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH)
export const peerIdFor = (code: string) => `aux-party-v1-${code}`
