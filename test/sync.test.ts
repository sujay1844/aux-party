import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runPhone, type Net, type Phone } from './sim.ts'

const nets: Record<string, Net> = {
  home: { oneWay: 3, jitter: 4, loss: 0.01, skew: 0 },
  crowded: { oneWay: 8, jitter: 40, loss: 0.1, skew: 3 },
}
const pct = (xs: number[], p: number) => Float64Array.from(xs).sort()[Math.floor((xs.length - 1) * p)]
const SEEDS = 150

function party(net: Net, extra: Partial<Phone> = {}) {
  const phones = Array.from({ length: SEEDS }, (_, i) =>
    runPhone({ net, nearLag: 40 + ((i * 37) % 260), farLag: 700 + ((i * 97) % 1500), seekJitter: 0.3, nudgeCost: (i * 7) % 45, ...extra }, i + 1, 90_000))
  assert.ok(phones.every((p) => p.actions.length > 0), 'every phone made at least one correction')
  return phones
}

for (const [name, net] of Object.entries(nets)) {
  test(`${name} wifi: phones settle together and stay there`, () => {
    const phones = party(net)
    const settled = phones.flatMap((p) => p.errors.slice(30_000 / 5).map(Math.abs))
    const worst = phones.map((p) => pct(p.errors.slice(30_000 / 5).map(Math.abs), 0.99))
    const settleTimes = phones.map((p) => (p.errors.findLastIndex((e) => Math.abs(e) > 30) + 1) * 5)
    const seeks = phones.map((p) => p.actions.filter((a) => a.type === 'seek').length)
    console.log(name, { median: pct(settled, 0.5).toFixed(1), p99: pct(settled, 0.99).toFixed(1), worstPhoneP99: Math.max(...worst).toFixed(1), settleP50: pct(settleTimes, 0.5), settleP95: pct(settleTimes, 0.95), maxSeeks: Math.max(...seeks), nudgesPerMinute: pct(phones.map((p) => p.actions.filter((a) => a.type === 'rate' && a.t > 30_000).length), 0.95) })
    assert.ok(pct(settled, 0.99) < 20, 'p99 error from the shared timeline under 20ms')
    assert.ok(pct(settleTimes, 0.95) < 20_000, '95% of phones settle within 20s')
  })
}

test('joining three minutes into a song lands in sync', () => {
  const phones = party(nets.home, { joinAt: 180_000 })
  const settleTimes = phones.map((p) => (p.errors.findLastIndex((e) => Math.abs(e) > 30) + 1) * 5)
  console.log('late join', { settleP50: pct(settleTimes, 0.5), settleP95: pct(settleTimes, 0.95) })
  assert.ok(pct(settleTimes, 0.95) < 20_000)
})

test('iPhones, where changing speed costs far more, still settle', () => {
  const phones = Array.from({ length: SEEDS }, (_, i) =>
    runPhone({ net: nets.home, nearLag: 120 + ((i * 37) % 200), farLag: 1500 + ((i * 97) % 1500), seekJitter: 0.3, nudgeCost: 130 + ((i * 7) % 60), joinAt: 60_000 }, i + 1, 90_000))
  const settleTimes = phones.map((p) => (p.errors.findLastIndex((e) => Math.abs(e) > 40) + 1) * 5)
  const settled = phones.flatMap((p) => p.errors.slice(40_000 / 5).map(Math.abs))
  console.log('iphone', { settleP50: pct(settleTimes, 0.5), settleP95: pct(settleTimes, 0.95), median: pct(settled, 0.5).toFixed(1), p99: pct(settled, 0.99).toFixed(1) })
  assert.ok(pct(settleTimes, 0.95) < 30_000)
  assert.ok(pct(settled, 0.99) < 40)
})

test('a phone that stalls mid-song catches back up', () => {
  const phones = party(nets.home, { stallAt: [40_000] })
  const after = phones.flatMap((p) => p.errors.slice(60_000 / 5).map(Math.abs))
  assert.ok(pct(after, 0.99) < 20)
})

test('a slow download at the start is not mistaken for a slow phone', () => {
  const phones = party(nets.home, { stallAt: [1000, 2000], slowUntil: 6000 })
  const settleTimes = phones.map((p) => (p.errors.findLastIndex((e) => Math.abs(e) > 30) + 1) * 5)
  console.log('slow start', { settleP50: pct(settleTimes, 0.5), settleP95: pct(settleTimes, 0.95) })
  assert.ok(pct(settleTimes, 0.95) < 15_000)
})

test('a terrible link stays calm instead of seeking forever', () => {
  const phones = party({ oneWay: 800, jitter: 150, loss: 0.2, skew: 0 })
  const lateSeeks = phones.map((p) => p.actions.filter((a) => a.type === 'seek' && a.t > 45_000).length)
  const settled = phones.flatMap((p) => p.errors.slice(45_000 / 5).map(Math.abs))
  console.log('terrible', { median: pct(settled, 0.5).toFixed(0), p99: pct(settled, 0.99).toFixed(0), lateSeeksMax: Math.max(...lateSeeks) })
  assert.ok(Math.max(...lateSeeks) <= 2)
})
