import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { advance, newFarm, HOUR, note, type Farm } from '../src/farm'
import { Routine } from '../src/game/autoplay'
import { View } from '../src/game/view'
import { cast, approved, choice, scene, crafts, planSchema, villageOutcome } from '../src/game/village'
import { starter } from '../src/model'
import { decode } from '../src/storage'
import { merge, shared } from '../src/merge'

function decision(f: Farm, idx = 0) {
  const jobs = new Routine(f).options()
  const selected = choice(jobs[idx % jobs.length])
  const actor = selected.contact ?? cast[1 + (f.turn % 8)].name
  const line = 'Shall I save you a seat?',
    recalled: string[] = []
  return planSchema.parse(
    JSON.parse(
      JSON.stringify({
        turn: f.turn,
        id: randomUUID(),
        beats: [
          { actor: 'Pip', action: selected.action, to: selected.contact, line, recalled },
          {
            actor,
            action: selected.contact ? 'reply' : crafts[actor],
            to: selected.contact ? 'Pip' : undefined,
            line: 'By the river!',
            recalled,
          },
        ],
      }),
    ),
  )
}

test('no payment loop or made-up actions while waiting, paused or returning from a long absence', () => {
  const f = newFarm(1)
  f.village = { enabled: true, changed: 3 }
  const waiting = advance(f, f.last + HOUR * 8)
  assert.equal(waiting.turn, 0)
  assert.equal(waiting.elapsed, 0)
  const plan = decision(f, 1)
  f.village.plan = plan
  const job = new Routine(f).plan()
  assert.equal(job.label, 'Watering pumpkins')
  assert.equal(new View(f).legs.length, 1)
  assert.equal(advance({ ...f, paused: true }, HOUR).turn, 0)
  const half = advance(f, 1 + job.duration / 2)
  const restored = decode(JSON.stringify({ ...starter(), farm: half })).farm
  assert.equal(new Routine(restored).plan().label, job.label)
  const next = advance(restored, 1000 * HOUR)
  assert.equal(next.turn, 1)
  assert.equal(next.world.stats.water, 1)
  assert.equal(next.village?.receipt?.id, plan.id)
  assert.match(next.village!.receipt!.outcome, /Watered/)
  assert.equal(advance(next, 2000 * HOUR).turn, 1)
  assert.ok(!next.village?.plan)
  assert.equal(f.village.plan, plan)
})
test('private planner logs and unrelated save data never enter scene payloads', () => {
  const f = newFarm(14)
  note(f, 'Finished “private tax return”.')
  f.world.history.push('untrusted data')
  const data = JSON.stringify(scene(f, new Routine(f).options()))
  assert.doesNotMatch(data, /private|untrusted|tasks|progressAt/)
  assert.match(data, /Starling Farm/)
  assert.match(data, /Bramblewick/)
})
test('an invalid tool or fabricated exchange cannot change the farm', () => {
  const f = newFarm(15)
  const plan = decision(f)
  const jobs = new Routine(f).options()
  plan.beats[1].action = 'give_money'
  assert.equal(approved(plan, jobs), undefined)
  plan.beats[1].action = 'send_letter'
  plan.beats[1].to = 'Maple'
  assert.equal(approved(plan, jobs), undefined)
  plan.beats.push({ actor: 'Maple', action: 'reply', to: 'Bea', line: 'Thanks', recalled: [] })
  assert.ok(approved(plan, jobs))
  plan.beats[0].action = 'edit_task'
  f.village = { enabled: true, changed: 1, plan }
  assert.equal(advance(f, HOUR).turn, 0)
  assert.throws(() =>
    planSchema.parse({ ...plan, beats: [{ ...plan.beats[0], gold: 900 }, plan.beats[1]] }),
  )
})
test('visits use the generated reply, and a full table belongs to all eight neighbors', () => {
  const f = newFarm(100)
  for (let i = 0; i < 8; i++) {
    f.turn = i
    villageOutcome(f.world, decision(f))
  }
  assert.equal(f.world.stats.suppers, 1)
  assert.equal(f.xp, 0)
  f.world.chapter = 1
  f.world.stats.market = f.world.day
  f.world.collected = f.world.day
  f.village = { enabled: true, changed: 1, plan: decision(f) }
  const next = advance(f, HOUR)
  assert.equal(next.world.stats.introductions, 1)
  assert.match(next.world.history[0], /By the river!/)
})
test('a pending choice wins over a later idle clock, toggles converge between clients', () => {
  const base = shared(starter(30))
  base.farm.village = { enabled: true, changed: 30 }
  const a = structuredClone(base)
  a.farm.village!.plan = decision(a.farm, 1)
  const b = structuredClone(base)
  b.farm.last = 5000
  const joined = merge(base, a, b).doc
  assert.equal(joined.farm.village?.plan?.id, a.farm.village!.plan.id)
  const off = structuredClone(b)
  off.farm.village = { enabled: false, changed: 5001 }
  const done = { ...a, farm: advance(a.farm, HOUR) }
  const merged = merge(base, done, off).doc
  assert.equal(merged.farm.turn, 1)
  assert.equal(merged.farm.village?.enabled, false)
  assert.ok(merged.farm.village?.receipt)
})
test('a varied tool policy still makes progress across the story and never exceeds the request limit', () => {
  let f = newFarm(1)
  let options = 0
  for (let i = 0; i < 1600; i++) {
    const jobs = new Routine(f).options()
    const description = scene(f, jobs)
    assert.ok(Buffer.byteLength(JSON.stringify(description)) < 15000)
    assert.ok(jobs.length <= 8)
    if (jobs.length > 1) options++
    f.village = { enabled: true, changed: 1, plan: decision(f, i % 5) }
    const job = new Routine(f).plan()
    assert.ok(!job.waiting)
    assert.notEqual(job.label, 'Finding a path home')
    f = advance(f, f.last + job.duration + 1)
    assert.equal(f.turn, i + 1)
    assert.ok(f.world.bag.every((n) => n >= 0))
    assert.ok(f.coins >= 0)
    if (f.world.stats.letters > 0) break
  }
  assert.ok(options > 30)
  assert.equal(f.world.chapter, 8)
  assert.ok(f.world.stats.letters > 0)
})

test('joining an active village cannot fast-forward 90 minutes of unsupervised work over it', () => {
  const base = shared(starter(10))
  const fromServer = structuredClone(base)
  fromServer.farm.village = { enabled: true, changed: 900, plan: decision(base.farm) }
  const waking = { ...base, farm: advance(base.farm, HOUR) }
  waking.farm.world.stats.tasks = 10
  const { doc, conflict } = merge(base, waking, fromServer)
  assert.ok(conflict)
  assert.equal(doc.farm.turn, 0)
  assert.equal(doc.farm.village?.plan?.id, fromServer.farm.village.plan!.id)
  assert.equal(doc.farm.world.stats.tasks, 10)
})
