import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance, newFarm, HOUR, rank, reward } from '../src/farm'
import { apply, starter } from '../src/model'
import { decode } from '../src/storage'
import { Routine } from '../src/game/autoplay'
import { SPELL, gardenWeather, shareSurplus, GARDEN_COST, tend } from '../src/game/garden'
import { cargo, deliveryFor, letterFor } from '../src/game/story'
import { View } from '../src/game/view'
import { practice } from '../src/game/state'

test('the first work session is relaxed even with a large batch of completed tasks', () => {
  const d = starter(1)
  const { farm } = apply(
    d,
    d.tasks.map((t) => ({ type: 'save', task: { ...t, status: 'done' } })),
    1,
  )
  assert.equal(farm.world.stats.tasks, 6)
  assert.equal(farm.gardenUntil, 1 + SPELL)
  assert.equal(farm.xp, 0)
  assert.equal(farm.coins, d.farm.coins)
  assert.deepEqual(farm.world.bag, d.farm.world.bag)
  const hour = advance(farm, 1 + HOUR)
  assert.ok(hour.world.day <= 2 && hour.world.chapter <= 2)
  assert.ok(hour.xp > 0 && hour.xp <= 12)
  let later = hour
  for (let i = 1; i < 8; i++) later = advance(later, later.last + HOUR)
  assert.equal(rank(later).level, 1)
  for (let i = 8; i < 24; i++) later = advance(later, later.last + HOUR)
  assert.equal(rank(later).level, 2)
})
test('garden care refreshes without stacking, then ends at the same instant live and offline', () => {
  const farm = newFarm(0)
  reward(farm, true, 'A')
  assert.equal(gardenWeather(farm), 'shower')
  const first = advance(farm, 3 * 60000)
  assert.equal(first.world.stats.gardenHelps, 1)
  const next = first.gardenNext
  reward(first, true, 'B')
  assert.equal(first.gardenNext, next)
  assert.equal(first.gardenUntil, 23 * 60000)
  const end = first.gardenUntil
  let live = decode(JSON.stringify({ ...starter(0), farm: first })).farm
  for (let at = first.last; at < end; at += 17_281) live = advance(live, at)
  const expired = advance(first, end)
  assert.deepEqual(expired, advance(live, end))
  assert.equal(gardenWeather(expired), null)
  assert.equal(expired.gardenNext, 0)
  assert.ok(expired.world.stats.gardenHelps >= 2 && expired.world.stats.gardenHelps <= 5)
  assert.equal(advance(expired, end + HOUR).world.stats.gardenHelps, expired.world.stats.gardenHelps)
  const paused = advance({ ...first, paused: true }, first.last + 5 * HOUR)
  assert.equal(paused.gardenUntil - paused.last, SPELL)
  assert.equal(paused.gardenNext - paused.last, first.gardenNext - first.last)
})
test('a shower, thaw, early sprout or hand-picked extra each need the right growing conditions', () => {
  const f = newFarm(0)
  const p = { crop: 2, age: 0, wet: false }
  f.world.plots = { '13,18': p }
  f.world.day = 22
  reward(f, true, 'A')
  assert.equal(gardenWeather(f), 'thaw')
  assert.equal(tend(f), '')
  f.last = f.gardenNext
  assert.match(tend(f), /frost/)
  assert.equal(p.wet, true)
  assert.equal(gardenWeather(f), 'sprout')
  assert.equal(tend(f), '')
  f.last = f.gardenNext
  assert.match(tend(f), /sprouted/)
  assert.equal(p.age, 1)
  assert.equal(gardenWeather(f), 'bloom')
  f.last = f.gardenNext
  assert.equal(tend(f), '')
  assert.equal(f.world.bag[7], 0)
  assert.match(tend(f, 2), /strawberry/)
  assert.equal(f.world.bag[7], 1)
  f.last = f.gardenUntil
  assert.equal(tend(f, 2), '')
})
test('migration retires the old boost, preserves a classic parcel and keeps earned level progress', () => {
  const data = starter(0)
  const old = JSON.parse(JSON.stringify(data))
  const f = old.farm
  delete f.gardenUntil
  delete f.gardenNext
  delete f.world.stats.lastClassicLetter
  delete f.world.stats.legacyLevels
  f.boost = 3
  f.xp = 9348
  f.coins = 90000
  f.world.chapter = 8
  f.world.stats.letters = 55
  f.world.stats.parcel = 1
  const migrated = decode(JSON.stringify(old))
  assert.equal(deliveryFor(migrated.farm.world).name, 'Supper on the pier')
  assert.equal('boost' in migrated.farm, false)
  assert.equal(migrated.farm.gardenUntil, 0)
  assert.deepEqual(rank(migrated.farm), { level: 94, earned: 48, needed: 100 })
  assert.deepEqual(decode(JSON.stringify(migrated)), migrated)
  assert.equal(migrated.farm.coins, f.coins)
  migrated.farm.xp += 52
  assert.deepEqual(rank(migrated.farm), { level: 95, earned: 0, needed: 120 })
  for (let i = 0; i < 1000; i++) practice(migrated.farm, 1)
  assert.equal(migrated.farm.xp, 9401)
})
test('surplus supports visible planting on the next trip, never touching previous savings', () => {
  const f = newFarm(0)
  f.coins = 90500
  shareSurplus(f, 90000)
  assert.equal(f.coins, 90000)
  assert.equal(f.world.stats.gardenFund, 500)
  f.world.stats.gardenFund = GARDEN_COST
  const r = new Routine(f),
    job = r.plan()
  assert.match(job.label, /Planting primroses/)
  assert.equal(f.world.stats.border0, undefined)
  r.complete(job)
  assert.equal(f.world.stats.border0, 0)
  assert.equal(f.world.stats.gardenFund, 0)
})
test('seasonal mail makes distinct rounds and a letter never changes in transit', () => {
  const w = newFarm(0).world
  const names = new Set<string>()
  for (let round = 0; round < 12; round++) {
    const stops = new Set<string>()
    for (let i = 1; i <= cargo.length; i++) {
      const number = (round + 1) * cargo.length + i
      w.stats.letters = number - 1
      const letter = deliveryFor(w)
      w.day += 9
      assert.deepEqual(letter, letterFor(w, number))
      stops.add(letter.via.join())
      names.add(letter.name)
    }
    assert.equal(stops.size, 6)
  }
  assert.equal(names.size, 28)
})
test('local stops animate at walking speed and return to the exact saved job destination', () => {
  const f = newFarm(0)
  for (let i = 0; i < 100; i++) {
    const view = new View(f)
    const job = view.job
    let elapsed = 0
    for (const leg of view.legs) {
      assert.equal(leg.start, elapsed)
      assert.ok(leg.walk < leg.end - leg.start)
      for (const [x, y] of leg.route) if (!job.boat) assert.ok(view.map.open(x, y))
      view.sample(leg.start, 'auto', true)
      assert.deepEqual([view.px, view.py], leg.from)
      elapsed = leg.end
    }
    assert.equal(elapsed, job.duration)
    view.sample(elapsed, 'auto', true)
    assert.deepEqual([view.px, view.py], job.route.at(-1) ?? [f.world.x, f.world.y])
    new Routine(f).complete(job)
  }
})
