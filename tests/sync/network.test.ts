import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, statSync } from 'node:fs'
import { spawnSync, execFileSync } from 'node:child_process'
import { service, binary } from './server'
import { synchronize, type Channel, type Checkpoint } from '../../src/sync'
import { clearSamples, day, starter, fresh, type Data } from '../../src/model'
import { shared, equal } from '../../src/merge'
import { decode } from '../../src/storage'
import { advance } from '../../src/farm'

type Server = Awaited<ReturnType<typeof service>>
function machine(s: Server, data = clearSamples(starter())) {
  const state = { data, checkpoint: undefined as Checkpoint | undefined, backups: [] as Data[] }
  const channel: Channel = {
    server: s.server,
    request: s.request,
    current: () => state,
    commit: async (cp, change) => {
      if (change?.backup) state.backups.push(state.data)
      if (change) state.data = { ...state.data, ...change.doc }
      state.checkpoint = cp
    },
  }
  function add(title: string) {
    const t = { ...fresh(day()), title }
    state.data.tasks = [...state.data.tasks, t]
    return t.id
  }
  return { state, channel, add, sync: (manual = false) => synchronize(channel, manual) }
}
const id = () => crypto.randomUUID()

test('auth, invalid requests, stale history, duplicate writes, one winner under contention and bounded payloads', async (t) => {
  const s = await service()
  t.after(s.close)
  const { env, server } = s
  assert.equal(
    spawnSync(binary, [], { env: { ...env, DAYBLOOM_TOKEN: 'bad' }, timeout: 2000 }).status,
    1,
  )
  assert.equal((await fetch(s.url + '/healthz')).status, 204)
  assert.equal((await s.post('read', {}, 'bad')).status, 401)
  assert.equal((await s.post('write', {}, 'bad')).status, 401)
  assert.equal((await s.post('read', { server: id() })).status, 412)
  assert.equal((await s.post('read', { base: id() })).status, 412)
  const doc = shared(clearSamples(starter()))
  const first = { server, id: id(), parent: null, doc }
  assert.equal((await s.post('write', { ...first, doc: { version: 1 } })).status, 422)
  assert.equal(
    (await s.post('write', { ...first, doc: { ...doc, token: 'must not save' } })).status,
    422,
  )
  assert.equal(
    (
      await s.post('write', {
        ...first,
        doc: { ...doc, goals: { [day()]: 'x'.repeat(8 * 1024 * 1024) } },
      })
    ).status,
    413,
  )
  assert.equal((await s.request('read', {})).head, null)
  assert.equal((await s.request('write', first)).head, first.id)
  assert.equal((await s.request('write', first)).head, first.id)
  const race = await Promise.all(
    Array.from({ length: 32 }, () => s.post('write', { ...first, id: id(), parent: first.id })),
  )
  assert.equal(race.filter((r) => r.status === 200).length, 1)
  assert.ok(race.every((r) => [200, 409, 503].includes(r.status)))
  assert.equal((await s.post('write', first)).status, 409)
  const { head } = await s.request('read', {})
  assert.deepEqual(await s.request('read', { server, base: head }), { server, head, accepted: false })
})

test('three machines offline, concurrent writes, overlapping fields, clean deletes and restart', async (t) => {
  const s = await service()
  t.after(s.close)
  const a = machine(s),
    b = machine(s, starter()),
    c = machine(s, starter())
  a.add('Tea')
  a.add('Coffee')
  await a.sync()
  b.state.data.volume = 0.9
  await Promise.all([b.sync(), c.sync()])
  assert.equal(b.state.data.volume, 0.9)
  assert.equal(b.state.data.tasks.length, 2)
  await s.stop()
  a.state.data.tasks[0].title = 'Green tea'
  b.state.data.tasks[0].priority = 3
  c.state.data.tasks[0].notes = 'Loose leaves'
  c.state.data.tasks.pop()
  a.add('A')
  b.add('B')
  c.add('C')
  await assert.rejects(a.sync())
  await s.start()
  const all = [a, b, c]
  await Promise.all(all.map((d) => d.sync()))
  await Promise.all(all.map((d) => d.sync()))
  for (const m of all) {
    assert.ok(equal(shared(m.state.data), shared(a.state.data)))
    assert.equal(m.state.data.tasks.length, 4)
    assert.equal(m.state.data.tasks[0].priority, 3)
    assert.equal(m.state.data.tasks[0].title, 'Green tea')
    assert.equal(m.state.data.tasks[0].notes, 'Loose leaves')
    assert.ok(!m.state.data.tasks.some((t) => t.title === 'Coffee'))
  }
  const head = (await s.request('read', {})).head
  await s.stop()
  await s.start()
  assert.equal((await s.request('read', {})).head, head)
  await b.sync()
  assert.equal((await s.request('read', {})).head, head)
  assert.equal(decode(s.cli('export', head)).tasks.length, 4)
})
test('dropped acknowledgement, process restart, newer remote edit, local delete and receipt beyond retention', async (t) => {
  const s = await service()
  t.after(s.close)
  const a = machine(s),
    b = machine(s)
  a.add('Shared')
  await a.sync()
  a.add('Temporary')
  a.channel.request = async (action, body) => {
    const value = await s.request(action, body)
    if (action === 'write') throw new Error('connection dropped after commit')
    return value
  }
  await assert.rejects(a.sync(), /dropped/)
  const pending = a.state.checkpoint!.pending!.id
  const restarted = machine(s)
  Object.assign(restarted.state, JSON.parse(JSON.stringify(a.state)))
  restarted.state.data.tasks.pop()
  await b.sync()
  for (let i = 0; i < 70; i++) {
    b.state.data.tasks[0].title = 'Draft ' + i
    await b.sync()
  }
  assert.ok(!s.cli('history').includes(pending))
  assert.ok((await s.request('read', { pending })).accepted)
  await restarted.sync()
  await b.sync()
  assert.deepEqual(
    b.state.data.tasks.map((t) => t.title),
    ['Draft 69'],
  )
  assert.equal(restarted.state.checkpoint?.pending, undefined)
})
test('failure before sending, in-flight local edits, retry and protection from rolled-back server', async (t) => {
  const s = await service()
  t.after(s.close)
  const a = machine(s)
  a.add('Initial')
  await a.sync()
  copyFileSync(s.db, s.db + '.snapshot')
  a.add('A')
  a.channel.request = async (action, body) => {
    if (action === 'write') throw new Error('network unavailable')
    return s.request(action, body)
  }
  await assert.rejects(a.sync())
  a.state.data.tasks.pop()
  let writing = true
  a.channel.request = async (action, body) => {
    if (action === 'write' && writing) {
      a.add('B')
      writing = false
    }
    return s.request(action, body)
  }
  await a.sync()
  assert.deepEqual(
    (await s.request('read', {})).doc.tasks.map((v: { title: string }) => v.title),
    ['Initial', 'B'],
  )
  await s.stop()
  copyFileSync(s.db + '.snapshot', s.db)
  await s.start()
  await assert.rejects(a.sync(), /412/)
  assert.equal(a.state.data.tasks.length, 2)
  assert.equal((await s.request('read', {})).doc.tasks.length, 1)
})
test('archive holds both sides of a text conflict, no writes from normal ticks, manual farm sync works', async (t) => {
  const s = await service()
  t.after(s.close)
  const a = machine(s),
    b = machine(s)
  a.add('Shared')
  await a.sync()
  await b.sync()
  a.state.data.tasks[0].notes = 'a'
  b.state.data.tasks[0].notes = 'b'
  await a.sync()
  await b.sync()
  await a.sync()
  assert.ok(b.state.checkpoint?.conflictAt)
  assert.equal(b.state.backups.at(-1)?.tasks[0].notes, 'b')
  assert.equal(a.state.data.tasks[0].notes, 'a\n\nb')
  const { head } = await s.request('read', {})
  a.state.data.farm = advance(a.state.data.farm, a.state.data.farm.last + 60000)
  await a.sync()
  assert.equal((await s.request('read', {})).head, head)
  await a.sync(true)
  assert.notEqual((await s.request('read', {})).head, head)
  await b.sync()
  assert.equal(a.state.data.farm.turn, b.state.data.farm.turn)
})
test('5000 tasks round trip and unchanged polls stay small', async (t) => {
  const s = await service()
  t.after(s.close)
  const a = machine(s),
    b = machine(s)
  a.state.data.tasks = Array.from({ length: 5000 }, (_, i) => ({
    ...fresh(day()),
    title: 'Task ' + i,
    notes: '🌱'.repeat(20),
  }))
  const start = performance.now()
  await a.sync()
  await b.sync()
  assert.equal(b.state.data.tasks.length, 5000)
  const poll = await s.post('read', { base: b.state.checkpoint!.base!.id })
  assert.ok((await poll.text()).length < 150)
  const memory =
    process.platform === 'win32'
      ? ''
      : execFileSync('ps', ['-o', 'rss=', '-p', String(s.pid)], { encoding: 'utf8' }).trim()
  t.diagnostic(
    'First upload + download ' +
      Math.round(performance.now() - start) +
      ' ms, DB ' +
      statSync(s.db).size +
      ' bytes, server RSS ' +
      memory +
      ' KiB',
  )
})
