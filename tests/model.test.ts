import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance, newFarm, condition, HOUR } from '../src/farm'
import { apply, clearSamples, day, forDay, fresh, starter } from '../src/model'
import { preparePlan } from '../src/agent'
import { decode } from '../src/storage'

const now = new Date(2026, 11, 11, 9).valueOf()
const today = day(new Date(now))

test('the local calendar rolls over independently of UTC and retains overdue work', () => {
  assert.equal(day(new Date(2026, 11, 31, 23, 59), 1), '2027-01-01')
  const d = starter(now)
  assert.equal(forDay(d.tasks, today, today).length, 6)
  assert.equal(forDay(d.tasks, '2026-12-12', '2026-12-12').length, 5)
  assert.equal(forDay(d.tasks, '2026-12-13', '2026-12-12').length, 1)
})
test('only a first finish encourages the garden, with no direct payouts', () => {
  let d = starter(now)
  const task = fresh(today)
  task.title = 'Pick lavender'
  const xp = d.farm.xp
  const coins = d.farm.coins
  for (const status of ['todo', 'doing', 'done', 'todo', 'doing', 'done'] as const) {
    d = apply(d, [{ type: 'save', task: { ...task, status } }], now)
  }
  assert.equal(d.farm.xp, xp)
  assert.equal(d.farm.coins, coins)
  assert.equal(d.farm.world.stats.tasks, 1)
  assert.equal(d.farm.gardenUntil, now + 20 * 60000)
  assert.equal(d.tasks.at(-1)?.finishedAt, today)
  const clean = clearSamples(d)
  assert.equal(clean.tasks.length, 1)
  assert.equal(clean.tasks[0].id, task.id)
  assert.deepEqual(clean.goals, {})
  assert.equal(apply(clean, [{ type: 'delete', id: task.id }], now).tasks.length, 0)
})
test('a long absence rests the farm, and clearing weeds never holds a trip hostage', () => {
  const start = newFarm(now)
  const end = now + 10 * 24 * HOUR
  const offline = advance(start, end)
  const capped = advance(start, now + 1.5 * HOUR)
  assert.deepEqual(offline.world, capped.world)
  assert.deepEqual(condition(offline), { weeds: 5, broken: true })
  assert.equal(start.log.length, 1)
  const later = advance(offline, end + HOUR * 1.5)
  assert.ok(later.turn > offline.turn)
  assert.equal(condition(later).broken, false)
  const d = { ...starter(now), farm: offline }
  const fixed = apply(d, [{ type: 'save', task: { ...d.tasks[1], status: 'doing' } }], end)
  assert.equal(fixed.farm.gardenUntil, 0)
  assert.equal(condition(fixed.farm).weeds, 0)
})
test('companions affect actual harvests and sales, while pause protects the farm', () => {
  const farm = newFarm(now)
  const first = advance(farm, now + 150000)
  assert.equal(first.crops, 2)
  const end = now + HOUR
  const day = advance(farm, end)
  assert.ok(day.world.stats.sale > 0)
  farm.upgrades = ['bees', 'hen']
  const next = advance(farm, end)
  assert.equal(advance(farm, now + 150000).crops, 4)
  assert.ok(next.coins > day.coins)
  const paused = advance({ ...farm, paused: true }, now + 72 * HOUR)
  assert.equal(paused.coins, farm.coins)
  assert.equal(condition(paused).broken, false)
  assert.deepEqual(paused.world, farm.world)
})
test('subscription plans validate before changing tasks, preserving unspecified fields', () => {
  const d = starter(now)
  const base = {
    kind: 'update',
    id: d.tasks[0].id,
    title: null,
    notes: null,
    status: 'done',
    date: null,
    time: null,
    project: null,
    priority: null,
  }
  const plan = (actions: object[]) =>
    preparePlan(JSON.stringify({ message: 'Ready', actions }), d, today)
  const c = plan([
    base,
    { ...base, kind: 'create', title: 'Bake bread', project: 'Personal', status: null, id: null },
    { ...base, kind: 'goal', title: 'Go outside' },
    { ...base, kind: 'delete', id: d.tasks[1].id },
  ])
  assert.equal(d.tasks[0].status, 'doing')
  assert.equal(c.creates.length, 1)
  assert.deepEqual(
    c.review.map((change) => change.type),
    ['save', 'goal', 'delete'],
  )
  const created = apply(d, c.creates, now)
  assert.equal(created.tasks.at(-1)?.title, 'Bake bread')
  assert.deepEqual(created.tasks.slice(0, -1), d.tasks)
  assert.deepEqual(created.goals, d.goals)
  const updated = apply(created, c.review, now)
  assert.equal(updated.tasks.filter((t) => t.title === 'Bake bread').length, 1)
  assert.equal(updated.tasks[0].status, 'done')
  assert.equal(updated.tasks[0].title, d.tasks[0].title)
  assert.equal(updated.goals[today], 'Go outside')
  assert.equal(updated.tasks.at(-1)?.project, 'Personal')
  assert.ok(!updated.tasks.some((t) => t.id === d.tasks[1].id))
  for (const invalid of [
    { id: 'unknown' },
    { project: 'unknown' },
    { time: '25:20' },
    { date: '2026-02-31' },
    { priority: 4 },
  ]) {
    assert.throws(() => plan([{ ...base, ...invalid }]))
  }
  assert.throws(() => plan([base, base]))
})
test('backup round trip and malformed input protection', () => {
  const sample = starter(now)
  assert.deepEqual(decode(JSON.stringify(sample)), JSON.parse(JSON.stringify(sample)))
  assert.throws(() => decode('{"version":0}'))
  assert.throws(() => decode(JSON.stringify({ ...sample, farm: { ...sample.farm, turn: -1 } })))
})
