// Long-running simulation against the shipping clock. No test speed flag,
// saved workspaces, or renderer required. Run with npx tsx scripts/soak.ts.
import assert from 'node:assert/strict'
import { advance, HOUR, rank, reward } from '../src/farm'
import { starter } from '../src/model'
import { decode } from '../src/storage'
import { birds } from '../src/game/wildlife'

const start = Date.UTC(2026, 0, 1, 12)
const data = starter(start)
let farm = data.farm
let peak = 0,
  previousLetters = 0,
  lastDelivery = 0,
  firstLevel = 0,
  active = 0
for (let date = 0; date < 365 * 5; date++) {
  if (date % 7 >= 5 || date % 365 >= 351) continue
  farm = advance(farm, start + date * 24 * HOUR)
  for (let hour = 0; hour < 8; hour++) {
    // Quiet days, typical work and batches of tasks. Exercise the late
    // economy with companions bought from profits once they are affordable.
    if (date % 6 && (hour * 7 + date) % 8 < 5) {
      for (let i = 0; i < (date % 4 === 1 ? 5 : 1); i++) reward(farm, true, 'Tend the balcony')
    }
    if (!farm.upgrades.length && farm.coins >= 850) {
      farm.coins -= 850
      farm.upgrades = ['cat', 'bees', 'hen']
    }
    farm = advance(farm, farm.last + HOUR)
    active++
    const w = farm.world
    if (!firstLevel && rank(farm).level > 1) firstLevel = active
    assert.ok(farm.coins >= 0 && farm.coins <= 1500)
    assert.ok(w.bag.every((n) => n >= 0) && w.seeds.every((n) => n >= 0))
    peak = Math.max(peak, ...w.bag)
    if (w.stats.letters > previousLetters) {
      previousLetters = w.stats.letters
      lastDelivery = active
    }
    assert.ok(active - lastDelivery < 72, 'The night post stalled')
    assert.ok(!farm.log.some((e) => e.text.includes('Found the path back')), 'Unreachable landmark')
  }
  const raw = JSON.stringify({ ...data, farm })
  const restored = decode(raw)
  assert.deepEqual(restored.farm, farm)
  farm = restored.farm
  if (date % 365 === 350)
    console.log({
      year: Math.floor(date / 365) + 1,
      hours: active,
      level: rank(farm).level,
      firstLevel,
      letters: previousLetters,
      flowerBeds: farm.world.stats.borders,
      sketches: farm.world.stats.sketches,
      species: birds.filter((_, i) => farm.world.stats['bird' + i]).length,
      maxItemStack: peak,
      bytes: raw.length,
      turn: farm.turn,
    })
}
assert.ok(previousLetters > 1000)
assert.equal(farm.world.chapter, 8)
assert.ok(farm.world.stats.sketches > 1000)
assert.equal(birds.filter((_, i) => farm.world.stats['bird' + i]).length, birds.length)
assert.equal(farm.log.length, 80)
assert.equal(farm.world.history.length, 40)
