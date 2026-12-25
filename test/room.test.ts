import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyRoom, handleRequest, leave, parseRequest, playSong, positionAt, ranked, setPlaying, viewFor, type Room } from '../src/room/room.ts'
import { videoIdFrom } from '../src/room/youtube-link.ts'

let n = 0
const send = (room: Room, guest: string, raw: unknown) => {
  const request = parseRequest(raw)
  return request ? handleRequest(room, guest, request, `s${n++}`) : room
}
const vid = (i: number) => `video${String(i).padStart(6, '0')}`
const party = () => ['a', 'b', 'c'].reduce((r, g) => send(r, g, { type: 'hello', name: g.toUpperCase() }), emptyRoom)

test('votes rank the queue, count once per guest and can be taken back', () => {
  let r = send(send(party(), 'a', { type: 'add', videoId: vid(1), title: 'One' }), 'b', { type: 'add', videoId: vid(2), title: 'Two' })
  const two = r.queue[1].id
  for (const g of ['c', 'c', 'c']) r = send(r, g, { type: 'vote', songId: two, on: true })
  assert.deepEqual(ranked(r).map((s) => [s.title, s.voters.length]), [['Two', 2], ['One', 1]])
  r = send(send(r, 'c', { type: 'vote', songId: two, on: false }), 'b', { type: 'vote', songId: two, on: false })
  assert.equal(ranked(r)[0].title, 'One')
})

test('adding a queued song again votes for it', () => {
  const r = ['a', 'b'].reduce((r, g) => send(r, g, { type: 'add', videoId: vid(1), title: 'One' }), party())
  assert.equal(r.queue.length, 1)
  assert.equal(r.queue[0].voters.length, 2)
})

test('one guest cannot flood the queue', () => {
  let r = party()
  for (let i = 0; i < 20; i++) r = send(r, 'a', { type: 'add', videoId: vid(i), title: 'x' })
  assert.equal(r.queue.length, 5)
})

test('guests cannot choose, pause, or act before joining, and junk is ignored', () => {
  const r = party()
  const junk = [null, 7, 'x', {}, { type: 'play', songId: 's0' }, { type: 'pause' }, { type: 'vote', songId: 1, on: true }, { type: 'add', videoId: '<script>', title: 'x' }]
  for (const j of junk) assert.equal(send(r, 'a', j), r)
  assert.equal(send(r, 'stranger', { type: 'add', videoId: vid(1), title: 'x' }), r)
})

test('guests never see other guests ids', () => {
  const r = send(party(), 'a', { type: 'add', videoId: vid(1), title: 'One' })
  const view = viewFor(r, 'b')
  assert.equal('voters' in view.queue[0], false)
  assert.deepEqual([view.queue[0].votes, view.queue[0].voted, viewFor(r, 'a').queue[0].voted], [1, false, true])
  assert.equal(leave(r, 'a').guests.a, undefined)
})

test('pausing holds position and resuming continues from it', () => {
  let r = send(party(), 'a', { type: 'add', videoId: vid(1), title: 'One' })
  r = playSong(r, r.queue[0].id, 1000)
  assert.equal(r.queue.length, 0)
  assert.equal(positionAt(r.now!, 6000), 5000)
  r = setPlaying(r, false, 6000)
  assert.equal(positionAt(r.now!, 9000), 5000)
  assert.equal(positionAt(setPlaying(r, true, 10_000).now!, 11_000), 6000)
})

test('reads every common YouTube link and rejects lookalikes', () => {
  const id = 'dQw4w9WgXcQ'
  for (const link of [id, `https://youtu.be/${id}?si=abc`, `https://www.youtube.com/watch?v=${id}&t=9`, `m.youtube.com/watch?v=${id}`, `https://music.youtube.com/watch?v=${id}&list=x`, `https://youtube.com/shorts/${id}`]) assert.equal(videoIdFrom(link), id, link)
  for (const bad of ['', 'hello', `https://notyoutube.com/watch?v=${id}`, `https://youtube.com.evil.com/watch?v=${id}`, 'https://youtube.com/watch?v=short']) assert.equal(videoIdFrom(bad), null, bad)
})
