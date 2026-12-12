import { test } from 'node:test'
import assert from 'node:assert/strict'
import { starter, apply } from '../src/model'
import { advance, HOUR, newFarm } from '../src/farm'
import { decode } from '../src/storage'
import { Routine } from '../src/game/autoplay'
import { View } from '../src/game/view'
import { Grid, ground, landscape, places, townsfolk } from '../src/game/map'
import { newWorld, nextDay, weather, seasonsOf, ready } from '../src/game/state'

test('every marked destination and scheduled villager is reachable from spawn', () => {
  const w = newWorld(),
    map = new Grid(0, landscape(w, 0))
  for (const [name, x, y] of places) assert.ok(map.route([18, 18], [x, y], 0), name)
  for (const time of [420, 800, 1100]) {
    w.time = time
    for (const t of townsfolk(w)) assert.ok(map.route([18, 18], [t.x, t.y], 1.45), t.id)
  }
  for (let floor = 1; floor <= 5; floor++) {
    w.room = floor
    const grid = new Grid(floor, landscape(w, 0))
    assert.ok(grid.route([12, 14], [12, 2], 1.45))
    assert.ok(grid.route([12, 14], [19, 5], 1.45))
  }
  const bridge = map.route([18, 18], [40, 15], 0)!
  assert.ok(bridge.some(([x, y]) => ground(x, y) === 'bridge'))
  assert.ok(bridge.every(([x, y]) => ground(x, y) !== 'water'))
})
test('crops require water and seasons roll over with a usable farm', () => {
  const w = newWorld(),
    p = w.plots['13,20']
  p.wet = false
  nextDay(w)
  assert.equal(p.age, 0)
  nextDay(w)
  assert.equal(weather(w.day), 'Rain')
  assert.equal(p.wet, true)
  nextDay(w)
  assert.ok(ready(p))
  for (let i = 0; i < 25; i++) nextDay(w)
  assert.equal(seasonsOf(w.day), 0)
})
test('older saves keep planner data, stock, XP and mine progress without waiting for input', () => {
  const data = starter(0)
  const clean = JSON.parse(JSON.stringify(data))
  delete clean.farm.world
  const legacy = decode(JSON.stringify(clean))
  assert.deepEqual(legacy.tasks, clean.tasks)
  assert.equal(legacy.farm.world.bag[5], data.farm.crops)
  assert.equal(legacy.farm.xp, data.farm.xp)
  const w = data.farm.world
  delete w.stats.shift
  w.room = w.mine = w.best = 2
  w.x = 12
  w.y = 14
  w.stats.chest1 = 1
  w.stats.item31 = 1
  w.bag[31] = 1
  const restored = decode(JSON.stringify(data))
  assert.equal(restored.farm.world.bag[31], 1)
  const next = advance(restored.farm, 90 * 60 * 1000)
  assert.ok(next.turn > 20)
  assert.ok(next.world.day > 1)
  assert.equal(next.world.stats.chest2, 1)
})
test('finishing a task preserves motion, resources, energy and the current route', () => {
  const data = starter(100)
  const f = data.farm
  f.world.energy = 25
  const half = advance(f, 200)
  const { farm } = apply(
    { ...data, farm: half },
    [{ type: 'save', task: { ...data.tasks[1], status: 'done' } }],
    200,
  )
  assert.equal(farm.world.energy, 25)
  assert.equal(half.world.energy, 25)
  assert.deepEqual(farm.world.seeds, half.world.seeds)
  assert.equal(half.world.seeds[0], 10)
  const a = new View(half),
    b = new View(farm)
  a.sample(200, 'auto', true)
  b.sample(200, 'auto', true)
  assert.equal(a.px, b.px)
  assert.equal(advance(half, 3500).turn, 0)
  assert.equal(advance(farm, 3500).turn, 0)
  assert.deepEqual(a.job.route, b.job.route)
  assert.equal(a.job.duration, b.job.duration)
  assert.deepEqual(decode(JSON.stringify({ ...data, farm })).farm, farm)
})
test('the whole story, automation, seasons and all seven delivery episodes run with no clicks', () => {
  const farm = newFarm(0),
    r = new Routine(farm)
  const w = farm.world
  const harvested = new Set<string>()
  const seen = new Set<number>(),
    rooms = new Set<number>(),
    seasons = new Set<number>()
  for (let i = 0; i < 170 * 42; i++) {
    const job = r.plan()
    assert.notEqual(job.label, 'Finding a path home')
    if (job.label.startsWith('Harvesting')) harvested.add(job.tile.join(','))
    if (job.tool === 6) assert.equal(ground(...job.tile), 'water')
    const grid = r.map
    let x = w.x,
      y = w.y
    for (const [a, b] of job.route) {
      assert.equal(Math.abs(a - x) + Math.abs(b - y), 1)
      if (job.boat) assert.ok(['water', 'pier'].includes(ground(a, b)))
      else assert.ok(grid.open(a, b))
      x = a
      y = b
    }
    assert.ok(Math.hypot(x - job.tile[0], y - job.tile[1]) <= 1.45)
    r.complete(job)
    seen.add(w.chapter)
    rooms.add(w.room)
    seasons.add(seasonsOf(w.day))
    assert.ok(w.energy >= 0 && w.water >= 0 && farm.coins >= 0)
    assert.ok(w.bag.every((n) => n >= 0) && w.seeds.every((n) => n >= 0))
  }
  assert.equal(seen.size, 9)
  assert.equal(harvested.size, Object.keys(w.plots).length)
  for (let i = 1; i <= 5; i++) assert.equal(w.stats['seal' + i], 1)
  assert.equal(w.stats.met, 4)
  assert.equal(w.stats.item31, 5)
  assert.equal(w.stats.lamp, 3)
  assert.equal(w.stats.lit, 1)
  assert.ok(w.stats.shipments >= 14)
  assert.ok(w.stats.festival > 1)
  assert.equal(rooms.size, 7)
  assert.equal(seasons.size, 4)
  assert.equal(w.perks.length, 6)
  assert.ok(w.cows >= 1 && w.hens > 1)
  assert.ok(w.bonds.every((n) => n >= 10))
  assert.equal(w.history.length, 40)
})
test('the rendered position follows the job that commits to disk, including across a restart', () => {
  let farm = newFarm(0)
  for (let i = 0; i < 48; i++) {
    const scene = new View(farm)
    const before = farm.world.room
    const original = structuredClone(farm)
    const end = farm.last + scene.job.duration
    scene.sample(end, 'auto', true)
    assert.deepEqual(farm, original)
    farm = advance(farm, end)
    if (farm.world.room === before) {
      assert.equal(scene.px, farm.world.x)
      assert.equal(scene.py, farm.world.y)
    }
    const restored = decode(JSON.stringify({ ...starter(), farm })).farm
    assert.deepEqual(restored, farm)
  }
})
test('a pause midway through a trip freezes both location and wear until resumed', () => {
  let f = advance(newFarm(0), 100)
  f.paused = true
  const start = new View(f)
  start.sample(f.last, 'auto', false)
  f = advance(f, 72 * HOUR)
  const later = new View(f)
  later.sample(f.last, 'auto', false)
  assert.equal(start.px, later.px)
  assert.equal(f.turn, 0)
  assert.equal(f.last - f.progressAt, 100)
  assert.equal(advance({ ...f, paused: false }, f.last + start.job.duration).turn, 1)
})

test('past farm totals cannot substitute for hearing the story or performing a repair', () => {
  const f = newFarm(0),
    r = new Routine(f),
    w = f.world
  Object.assign(w.stats, {
    sale: 500,
    met: 4,
    fish: 40,
    order: 30,
    gift: 500,
    feed: 500,
    cook: 500,
    item10: 800,
    lamp: 3,
  })
  const ends: string[] = []
  for (let i = 0; i < 2000 && w.chapter < 8; i++) {
    const j = r.plan()
    const before = w.chapter
    r.complete(j)
    if (w.chapter !== before) ends.push(j.label)
  }
  assert.deepEqual(ends, [
    'Trying Gran’s key at the well',
    'Reading the ferry log',
    'Serving the crew lunch',
    'Tracing the shards with Finch',
    'Collecting the mended lens',
    'Decoding the flashes with Iona',
    'Sending three flashes south',
    'Ringing the ferry bell',
  ])
  assert.equal(w.stats.introductions, 4)
  assert.equal(w.stats.crewCatch, 2)
  assert.equal(w.stats.crossings, 2)
})

test('an existing Lantern Night save starts the new mail route, keeping prior income and shipments', () => {
  const data = starter(0),
    r = new Routine(data.farm)
  while (data.farm.world.chapter < 8 && data.farm.turn < 2000) r.complete(r.plan())
  const w = data.farm.world
  delete w.stats.postEdition
  delete w.stats.signal
  w.stats.shipments = 33
  const copy = decode(JSON.stringify(data))
  assert.deepEqual(copy.farm.world.bag, w.bag)
  assert.equal(copy.farm.coins, data.farm.coins)
  assert.equal(copy.farm.world.stats.signal, 1)
  let later = copy.farm
  for (let i = 0; i < 32; i++) later = advance(later, later.last + HOUR)
  assert.ok(later.world.stats.letters >= 7)
  assert.equal(later.world.stats.shipments, 33 + later.world.stats.letters)
})

test('a saved crossing resumes afloat and the recipient gets the parcel only after the errand', () => {
  const f = newFarm(0),
    r = new Routine(f),
    w = f.world
  for (let i = 0; i < 2200; i++) {
    const job = r.plan()
    if (job.boat && w.stats.parcel) {
      f.elapsed = job.walk / 2
      const restored = decode(JSON.stringify({ ...starter(0), farm: f })).farm
      const v = new View(restored)
      v.sample(0, 'auto', true)
      assert.equal(ground(v.w.x, v.w.y), 'water')
      assert.equal(v.job.boat, true)
      const paid = f.coins
      const route = new Routine(restored)
      route.complete(route.plan())
      assert.equal(route.w.stats.arrived, 1)
      assert.equal(route.w.stats.letters || 0, 0)
      route.complete(route.plan())
      assert.equal(route.w.stats.errand, 1)
      assert.equal(restored.coins, paid)
      route.complete(route.plan())
      assert.equal(route.w.stats.letters, 1)
      assert.equal(restored.coins, Math.min(1500, paid + 600))
      assert.equal(route.w.stats.parcel, 0)
      assert.equal(route.w.stats.returnDock, 1)
      return
    }
    r.complete(job)
  }
  assert.fail('the first crossing was never scheduled')
})
