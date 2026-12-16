import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, HOUR, newFarm, type Farm } from '../src/farm'
import { Routine } from '../src/game/autoplay'
import { agencyJob, perception } from '../src/game/agency'
import { clock, names, residents, settlement } from '../src/game/residents'
import { View } from '../src/game/view'
import { planSchema, type Plan } from '../src/game/village'
import { starter } from '../src/model'
import { decode } from '../src/storage'
import { merge, shared } from '../src/merge'
import { items } from '../src/game/state'

function start() {
  const f = newFarm(1)
  f.village = { enabled: true, changed: 1, life: settlement(f) }
  return f
}
function select(
  f: Farm,
  action: string,
  params: Record<string, string> = {},
  pace = 'brief',
  goal = 'Find a home for the seed collection',
) {
  const actor = perception(f).actor
  return planSchema.parse({
    turn: f.turn,
    version: 2,
    id: crypto.randomUUID(),
    beats: [
      {
        actor,
        action,
        params,
        to: params.to,
        pace,
        goal,
        line: 'Have you seen the old seed ledger?',
        recalled: [],
      },
    ],
  })
}
function run(
  f: Farm,
  action: string,
  params: Record<string, string> = {},
  pace = 'brief',
  goal?: string,
) {
  const plan = select(f, action, params, pace, goal)
  const input = { ...f, village: { ...f.village!, receipt: undefined, plan } }
  const before = JSON.stringify(input)
  const job = new Routine(input).plan()
  assert.ok(!job.waiting, JSON.stringify(plan.beats[0]))
  const next = advance(input, input.last + job.duration)
  assert.equal(JSON.stringify(input), before)
  assert.equal(next.turn, input.turn + 1)
  assert.equal(next.village?.receipt?.id, plan.id)
  return next
}
function total(f: Farm) {
  return residents(f).reduce((n, p) => n + p.coins, f.village!.life!.market.coins)
}

test('Pip can leave ripe fields and change goals. Each resident sets their own next decision time', () => {
  let f = start()
  const snapshot = structuredClone(f.world.plots)
  f = run(f, 'travel', { place: 'Starwatch' }, 'long', 'Watch for the comet')
  assert.deepEqual(f.world.plots, snapshot)
  assert.equal(f.world.x, 96)
  assert.equal(perception(f).actor, 'Bea')
  for (let i = 1; i < 9; i++) {
    assert.equal(perception(f).actor, names[i])
    f = run(f, i === 2 ? 'reflect' : 'sleep')
  }
  assert.equal(perception(f).actor, 'Maple')
  assert.equal(f.village!.life!.people[0].goal, 'Watch for the comet')
  f = run(f, 'sleep')
  assert.equal(perception(f).actor, 'Pip')
  assert.equal(perception(f).self.goal, 'Watch for the comet')
  f = run(f, 'post_notice', {}, 'brief', 'Find a new baker')
  assert.equal(f.village!.life!.people[0].goal, 'Find a new baker')
  assert.match(perception(f).public.board[0], /seed ledger/)
  assert.doesNotMatch(perception(f).public.board[0], /new baker/)
})

test('a direct letter goes only to its recipient, who can ignore it and keep working', () => {
  let f = start()
  f = run(f, 'write_letter', { to: 'Bea' })
  assert.match(perception(f).self.inbox[0], /seed ledger/)
  assert.ok(!('reply' in perception(f).actions))
  assert.doesNotMatch(JSON.stringify(perception(f)), /Find a home/)
  const pip = structuredClone(residents(f)[0])
  const view = new View({
    ...f,
    village: { ...f.village!, plan: select(f, 'harvest', { plot: '13,18' }) },
  })
  assert.equal(view.actor, 1)
  assert.equal(view.villagers.length, 8)
  assert.ok(view.villagers.some((t) => t.variant === 8))
  assert.deepEqual(view.legs[0].from, [residents(f)[1].x, residents(f)[1].y])
  f = run(f, 'harvest', { plot: '13,18' })
  assert.equal(residents(f)[1].stock[5], 1)
  assert.equal(f.world.plots['13,18'].crop, -1)
  assert.deepEqual(residents(f)[0], pip)
  assert.doesNotMatch(JSON.stringify(perception(f)), /ledger|Find a home/)
  assert.deepEqual(perception(f).self.inbox, [])
})

test('a sale requires independent consent, escrow survives reload, money and goods are conserved', () => {
  const f = start()
  const money = total(f)
  const held = run(f, 'offer_sale', { item: 'Bread', price: '10', to: 'Bea' })
  const reload = decode(JSON.stringify({ ...starter(), farm: held })).farm
  assert.equal(reload.world.bag[16], 1)
  assert.equal(perception(reload).self.offers[0]?.price, 10)
  const refused = run(reload, 'decline_sale', { to: 'Pip' })
  assert.equal(refused.world.bag[16], 2)
  assert.equal(total(refused), money)
  const sold = run(reload, 'accept_sale', { to: 'Pip' })
  assert.equal(residents(sold)[1].coins, 25)
  assert.equal(residents(sold)[1].stock[16], 1)
  assert.equal(sold.coins, 60)
  assert.equal(total(sold), money)
  assert.equal(residents(sold)[0].offer, undefined)
  const base = shared({ ...starter(), farm: reload })
  const merged = merge(base, { ...base, farm: sold }, { ...base, farm: structuredClone(sold) }).doc.farm
  assert.equal(total(merged), money)
  const poor = run(f, 'offer_sale', { item: 'Bread', price: '100', to: 'Bea' })
  assert.ok(!perception(poor).actions.accept_sale)
  assert.ok(perception(poor).actions.decline_sale)
  let ignored = poor
  for (let i = 0; i < 8; i++) ignored = run(ignored, 'sleep')
  assert.equal(ignored.world.bag[16], 1)
  assert.equal(run(ignored, 'withdraw_sale', { to: 'Bea' }).world.bag[16], 2)
})

test('depleted market, depleted energy and empty purses survive dawns with no rescues or hidden meals', () => {
  let f = start()
  f.coins = 0
  const life = f.village!.life!
  life.market.coins = 0
  life.market.stock.fill(0)
  for (const p of life.neighbors) {
    p.coins = 0
    p.energy = 0
  }
  f.world.bonds.fill(12)
  f.world.perks.push('Apiary')
  f.world.energy = 0
  const initial = residents(f).map((p) => p.stock)
  for (let t = 0; t < 180; t++) {
    const { actions } = perception(f)
    for (const name of ['buy', 'sell', 'fish', 'harvest']) assert.ok(!actions[name])
    assert.ok(actions.write_letter && actions.reflect && actions.rest)
    f = run(f, 'reflect', {}, 'long')
  }
  assert.ok(f.world.day >= 3)
  assert.equal(total(f), 0)
  assert.equal(f.world.energy, 0)
  assert.deepEqual(
    residents(f).map((p) => p.stock),
    initial,
  )
  assert.equal(f.xp, 0)
  assert.equal(f.world.chapter, 0)
  assert.equal(f.world.stats.gardenFund, undefined)
})

test('market stock and coins transfer both ways and personal goods can be traded to Pip', () => {
  let f = start()
  const money = total(f)
  f = run(f, 'buy', { item: 'Wheat' })
  assert.equal(f.village!.life!.market.stock[8], 2)
  assert.equal(f.world.bag[8], 1)
  f = run(f, 'give', { to: 'Pip', item: 'Strawberry seed' })
  assert.equal(f.world.seeds[2], 5)
  f = run(f, 'sell', { item: 'Wheat' })
  assert.equal(f.village!.life!.market.stock[8], 3)
  assert.equal(total(f), money)
  assert.ok(residents(f)[2].coins > 35)
})

test('actor, exact parameters, inventory, recipients and turn are checked on execution', () => {
  const f = start()
  const plan = select(f, 'give', { item: 'Bread', to: 'Bea' })
  const bad: Plan[] = [
    { ...plan, turn: 10 },
    select(f, 'give', { item: 'Milk', to: 'Bea' }),
    select(f, 'talk', { to: 'Pip' }),
    select(f, 'edit_task'),
    select(f, 'sleep', { gold: '100' }),
    select(f, 'water', { plot: '800,2' }),
  ]
  for (const b of [{ to: 'Maple' as const }, { actor: 'Nell' as const }])
    bad.push({ ...plan, beats: [{ ...plan.beats[0], ...b }] })
  for (const p of bad) assert.equal(agencyJob(f, p), undefined)
  assert.throws(() => planSchema.parse({ ...plan, beats: [...plan.beats, ...plan.beats] }))
  assert.throws(() => planSchema.parse({ ...plan, beats: [{ ...plan.beats[0], money: 50 }] }))
  const before = advance(f, HOUR)
  assert.equal(before.turn, 0)
  assert.equal(clock(before), clock(f))
  assert.equal(advance({ ...f, village: { ...f.village!, plan } }, 100 * HOUR).turn, 1)
})

test('legacy migration preserves indoor location until explicitly leaving, no planner text in scene', () => {
  const f = start()
  delete f.village!.life
  f.world.room = 6
  f.world.x = 6
  f.world.y = 5
  f.world.history.push('Sensitive')
  f.log.push({ text: 'Sensitive', at: 1 })
  assert.doesNotMatch(JSON.stringify(perception(f)), /Sensitive|choices|tasks|story|chapter/)
  assert.ok(perception(f).actions.go_outside)
  assert.ok(!perception(f).actions.harvest)
  const outside = run(f, 'go_outside')
  assert.equal(outside.world.room, 0)
  assert.equal(residents(outside).length, 9)
})

test('over many days all choices are executable, saveable and within the wire limit', () => {
  let f = start()
  let seed = 123456
  const roll = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed % n
  }
  const money = total(f)
  const used = new Set<string>()
  const actors = new Set<string>()
  for (let t = 0; t < 1100; t++) {
    const scene = perception(f)
    const keys = Object.keys(scene.actions)
    assert.ok(Buffer.byteLength(JSON.stringify(scene)) < 15000)
    assert.ok(keys.length >= 4)
    const name = keys.find((n) => !used.has(n)) ?? keys[roll(keys.length)]
    actors.add(scene.actor)
    used.add(name)
    const params = Object.fromEntries(
      Object.entries(scene.actions[name].args).map(([k, v]) => [k, v[roll(v.length)]]),
    )
    f = run(f, name, params, ['brief', 'steady', 'long'][roll(3)])
    assert.equal(total(f), money)
    assert.equal(f.world.bag.length, items.length)
    if (t % 25 === 0) f = decode(JSON.stringify({ ...starter(), farm: f })).farm
  }
  assert.equal(actors.size, 9)
  assert.ok(used.size >= 25, [...used].join(' '))
  assert.ok(f.world.day > 5)
})
