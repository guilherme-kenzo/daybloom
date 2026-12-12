import { test } from 'node:test'
import assert from 'node:assert/strict'
import { starter, apply } from '../src/model'
import { advance, STEP } from '../src/farm'
import { decode } from '../src/storage'
import { Game } from '../src/game/play'
import { Grid, ground, landscape, places, townsfolk, type XY } from '../src/game/map'
import { newWorld, chapterReady, nextDay, recipes, weather, seasonsOf, ready } from '../src/game/state'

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
test('existing saves migrate, task rewards carry over and offline tending respects pause', () => {
  const old = starter()
  const g = new Game(decode(JSON.stringify(old)).farm)
  g.w.energy = 25
  const updated = apply(
    { ...old, farm: g.f },
    [{ type: 'save', task: { ...old.tasks[1], status: 'done' } }],
    g.f.last,
  )
  assert.equal(updated.farm.world!.energy, 55)
  assert.equal(g.w.energy, 25)
  assert.equal(updated.farm.world!.seeds[0], 13)
  assert.equal(g.w.seeds[0], 10)
  const time = g.f.last + STEP * 8 * 24
  const active = advance(g.f, time)
  assert.ok(ready(active.world!.plots['12,20']))
  assert.ok(!ready(g.w.plots['12,20']))
  assert.deepEqual(advance({ ...g.f, paused: true }, time).world, g.w)
  assert.deepEqual(decode(JSON.stringify({ ...old, farm: active })).farm, active)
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
test('auto mode performs real harvesting and planting and stops on player control', () => {
  const g = new Game(starter().farm)
  g.toggleAuto()
  for (let i = 1; i <= 1600; i++) g.tick(i * 65)
  assert.ok(g.w.stats.harvest >= 3)
  assert.ok(g.w.stats.plant >= 2)
  g.keyboardAction()
  if (g.auto) g.toggleAuto()
  assert.ok(!g.auto)
})
test('complete the entire quest line through normal routes, trades, crafting and sleep', () => {
  const data = starter(),
    g = new Game(data.farm),
    w = g.w
  let t = 0
  function go(x: number, y: number) {
    g.show(null)
    const startRoom = w.room
    g.aim(g.targetAt(x, y))
    for (let i = 0; i < 750 && (g.path.length || g.moving || g.target); i++) g.tick((t += 80))
    assert.ok(
      Math.hypot(x - w.x, y - w.y) <= 1.5 || w.room !== startRoom,
      'route to ' + [x, y] + ' ended at ' + [w.x, w.y] + ': ' + g.notice,
    )
    assert.doesNotThrow(() => decode(JSON.stringify({ ...data, farm: g.f })))
  }
  function claim() {
    assert.ok(chapterReady(w), 'chapter ' + w.chapter + ' ' + JSON.stringify(w.stats))
    g.claim()
  }
  function npc(i: number) {
    const p = g.villagers[i]
    go(p.x, p.y)
    assert.equal(g.scene, 'talk')
    assert.equal(g.person, i)
  }
  function home() {
    go(13, 15)
    assert.equal(w.room, 6)
  }
  function rest() {
    home()
    go(13, 4)
    assert.equal(g.scene, 'night')
    g.show(null)
  }
  function fish() {
    go(30, 20)
    assert.equal(g.scene, 'fish')
    for (let step = 0; step < 2; step++) {
      // Time the two clicks at the center of the moving target.
      g.fishStart = performance.now() - Math.acos(1 - 2 * g.fishCenter) / 0.0038
      g.reel()
    }
    assert.equal(g.scene, null)
  }
  for (let i = 0; i < 3; i++) {
    go(16 - i, 18)
    go(16 - i, 18)
    go(16 - i, 18)
  }
  claim()
  for (let x = 20; x < 25; x++) go(x, 18)
  for (let x = 12; x <= 16; x++) go(x, 19)
  for (let i = 0; i < 4; i++) {
    npc(i)
    g.gift(5)
  }
  go(40, 14)
  assert.equal(g.scene, 'market')
  g.sell(6, 3)
  claim()
  fish()
  fish()
  for (const xy of [
    [7, 20],
    [6, 19],
    [6, 14],
    [6, 12],
    [8, 25],
    [9, 26],
    [27, 12],
    [26, 9],
    [23, 26],
    [25, 27],
  ] as XY[])
    go(...xy)
  assert.ok(w.bag[10] >= 15, 'timber ' + w.bag[10])
  assert.ok(w.bag[11] >= 4)
  claim()
  go(44, 6)
  assert.equal(g.scene, 'mine')
  g.enterMine(1)
  for (let i = 1; i <= 5; i++) {
    assert.equal(w.room, i)
    if (w.energy < 20) g.eat(16)
    go(19, 5)
    for (let n = 0; n < 3; n++) {
      const rock = g.map.list.find(
        (a) => ['rock', 'ore'].includes(a.kind) && g.map.route([w.x, w.y], [a.x, a.y], 1.45),
      )!
      go(rock.x, rock.y)
    }
    assert.equal(w.stats['dug' + i], 3)
    go(12, 2)
  }
  assert.equal(w.room, 0)
  claim()
  go(24, 14)
  g.handleBarn('Feed')
  g.handleBarn('Collect')
  rest()
  go(24, 14)
  g.handleBarn('Feed')
  g.handleBarn('Collect')
  go(40, 14)
  // Buy more seeds and plant wheat for the village supper.
  g.purchase(3, 5)
  for (let i = 0; i < 5; i++) {
    go(20 + i, 18)
    go(20 + i, 18)
  }
  rest()
  for (let i = 0; i < 5; i++) go(20 + i, 18)
  home()
  go(3, 3)
  assert.equal(g.scene, 'brew')
  for (let i = 0; i < 3; i++) g.craft(recipes[0])
  claim()
  go(8, 11)
  for (let i = 0; i <= 2; i++) {
    go(16 - i, 18)
  }
  npc(0)
  g.order()
  npc(2)
  g.order()
  npc(3)
  g.order()
  claim()
  home()
  go(8, 3)
  assert.equal(g.scene, 'craft')
  for (let i = 0; i < 3; i++) g.craft(recipes[5])
  go(8, 11)
  for (let i = 0; i < 3; i++) {
    g.placing = 29
    go(22 + i, 21)
  }
  go(43, 31)
  assert.equal(g.scene, 'beacon')
  g.light()
  claim()
  // Let game time run to dusk.
  g.show(null)
  while (w.time < 1080) g.tick((t += 85))
  go(43, 31)
  g.light()
  assert.equal(g.scene, 'festival')
  claim()
  assert.equal(w.chapter, 8)
  const restored = new Game(decode(JSON.stringify({ ...data, farm: g.f })).farm)
  assert.equal(restored.w.chapter, 8)
  assert.ok(restored.w.stats.lit)
})

test('equipped tools save energy, sow rows, and extend casting range', () => {
  const g = new Game(starter().farm)
  g.teleport(0, 8, 20)
  g.select(4)
  g.aim(g.targetAt(7, 20))
  assert.equal(g.w.energy, 97)
  assert.equal(g.w.bag[10], 3)
  g.teleport(0, 17, 18)
  for (let x = 15; x <= 17; x++) g.w.plots[x + ',18'] = { crop: -1, wet: false, age: 0 }
  g.select(3)
  g.aim(g.targetAt(16, 18))
  assert.equal(g.w.stats.plant, 3)
  assert.equal(g.w.seeds[0], 7)
  g.teleport(0, 16, 33)
  g.select(6)
  g.aim(g.targetAt(16, 37))
  assert.equal(g.scene, 'fish')
})
test('a moved lamp counts once and the ferry accepts one complete shipment per day', () => {
  const g = new Game(starter().farm),
    w = g.w
  g.teleport(0, 22, 20)
  w.bag[29] = 1
  for (let i = 0; i < 3; i++) {
    g.placing = 29
    g.aim(g.targetAt(22, 21))
    assert.equal(w.stats.lamp, 1)
    g.aim(g.targetAt(22, 21))
    assert.equal(w.stats.lamp, 0)
  }
  w.stats.festival = 1
  const coins = g.f.coins
  g.ship()
  assert.equal(g.f.coins, coins)
  for (const [id, n] of g.freight.cost) w.bag[id] = n
  const first = g.freight
  g.ship()
  assert.equal(g.f.coins, coins + first.gold)
  for (const [id] of first.cost) assert.equal(w.bag[id], 0)
  for (const [id, n] of g.freight.cost) w.bag[id] = n
  g.ship()
  assert.equal(w.stats.shipments, 1)
  g.sleep()
  g.ship()
  assert.equal(w.stats.shipments, 2)
})
test('daily gifts, close friends and clean recovery after midnight', () => {
  const g = new Game(starter().farm),
    w = g.w
  w.bonds[0] = 6
  w.bag[7] = 2
  g.gift(7)
  g.gift(7)
  assert.equal(w.bag[7], 1)
  assert.equal(w.bonds[0], 10)
  w.bonds[1] = 10
  const bread = w.bag[16],
    seeds = w.seeds[2]
  w.time = 1439.95
  g.tick(1)
  g.tick(90)
  assert.equal(w.day, 2)
  assert.equal(w.energy, 75)
  assert.equal(w.bag[16], bread + 1)
  assert.equal(w.seeds[2], seeds + 2)
  assert.equal(g.scene, 'night')
})

test('an unattended valley grows in real time without skipping the story or spending inventory', () => {
  const g = new Game(starter().farm)
  const world = g.w,
    stock = world.bag.slice(),
    start = world.time
  g.idle(1000000, g.f.last + 1000000)
  assert.equal(g.w, world)
  assert.equal(g.f.world, world)
  assert.equal(world.time, start)
  assert.equal(world.day, 1)
  assert.deepEqual(world.bag, stock)
  assert.ok(ready(world.plots['13,20']))
  g.tick(1000040)
  assert.ok(world.time > start && world.time < start + 1)
})

test('interact pressed during the last step opens the shop on arrival', () => {
  const g = new Game(starter().farm)
  g.teleport(0, 39, 15)
  g.walk([40, 15])
  g.tick(50)
  assert.ok(g.moving)
  g.keyboardAction()
  for (let i = 1; i <= 6; i++) g.tick(50 + i * 60)
  assert.equal(g.scene, 'market')
})
