import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance, newFarm, condition, HOUR, STEP, pace, activities } from '../src/farm'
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
test('tasks reward the first start and finish only, even if reopened', () => {
  let d = starter(now)
  const task = fresh(today)
  task.title = 'Pick lavender'
  const xp = d.farm.xp
  const coins = d.farm.coins
  for (const status of ['todo', 'doing', 'done', 'todo', 'doing', 'done'] as const) {
    d = apply(d, [{ type: 'save', task: { ...task, status } }], now)
  }
  assert.equal(d.farm.xp, xp + 30)
  assert.equal(d.farm.coins, coins + 15)
  assert.equal(pace(d.farm), 1.75)
  assert.equal(d.tasks.at(-1)?.finishedAt, today)
  const clean = clearSamples(d)
  assert.equal(clean.tasks.length, 1)
  assert.equal(clean.tasks[0].id, task.id)
  assert.deepEqual(clean.goals, {})
  assert.equal(apply(clean, [{ type: 'delete', id: task.id }], now).tasks.length, 0)
})
test('offline progression and live progression agree across wear thresholds', () => {
  const start = newFarm(now)
  start.boost = 1.25
  const end = now + 26 * HOUR
  const offline = advance(start, end)
  let live = start
  for (let t = now; t < end; t += 61511) live = advance(live, t)
  assert.deepEqual(offline, advance(live, end))
  assert.deepEqual(condition(offline), { weeds: 10, broken: true })
  assert.equal(pace(offline), 0)
  assert.ok(offline.friendship > 0)
  assert.equal(start.log.length, 1)
  assert.equal(offline.log.length, 80)
  const d = { ...starter(now), farm: offline }
  const fixed = apply(d, [{ type: 'save', task: { ...d.tasks[1], status: 'doing' } }], end)
  assert.equal(pace(fixed.farm), 1.25)
  assert.equal(condition(fixed.farm).weeds, 0)
})
test('farm trades, befriends visitors, doubles harvest and respects rest', () => {
  const farm = newFarm(now)
  const end = now + activities.length * STEP
  assert.equal(advance(farm, end).coins, 58)
  farm.upgrades = ['bees', 'hen']
  const next = advance(farm, end)
  assert.equal(next.friendship, 1)
  assert.equal(next.coins, 82)
  assert.equal(next.xp, 2)
  const paused = advance({ ...farm, paused: true }, now + 72 * HOUR)
  assert.equal(paused.coins, farm.coins)
  assert.equal(condition(paused).broken, false)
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
  const updated = apply(d, c.changes, now)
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
  assert.throws(() => decode(JSON.stringify({ ...sample, farm: { ...sample.farm, turn: 88 } })))
})
