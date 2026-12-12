import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, clearSamples, day, fresh, starter, type Data } from '../src/model'
import { advance } from '../src/farm'
import { merge, shared, equal } from '../src/merge'
import { synchronize, type Channel } from '../src/sync'

const now = Date.now(),
  date = day()
function workspace() {
  const d = clearSamples(starter(now))
  d.tasks = ['Plant', 'Water', 'Harvest'].map((title) => ({ ...fresh(date, 'Work'), title }))
  d.goals[date] = 'Tend garden'
  return d
}
function copies() {
  const b = workspace()
  return { b, l: structuredClone(b), r: structuredClone(b) }
}
test('first connection unifies real data without duplicates, examples or preferences from the second machine', () => {
  const a = starter(),
    b = starter()
  const untouched = merge(undefined, a, b)
  assert.ok(equal(untouched.doc, shared(b)))
  const saved = apply(a, [{ type: 'save', task: { ...a.tasks[0], title: 'A real edit' } }])
  const remote = workspace()
  const { doc } = merge(undefined, saved, remote)
  assert.equal(doc.tasks.length, remote.tasks.length + 1)
  assert.ok(doc.tasks.some((t) => t.title === 'A real edit'))
  assert.equal(doc.sampleGoal, undefined)
  assert.ok(!('volume' in doc))
  assert.equal(doc.goals[date], 'Tend garden')
})

test('independent fields, links, dates, local move and concurrent insert merge', () => {
  const { b, l, r } = copies()
  l.tasks[0].priority = 3
  l.tasks.reverse()
  r.tasks[0].title = 'Plant peas'
  r.tasks.push({ ...fresh(date), title: 'New' })
  l.projects[0].name = 'My work'
  r.projects[0].color = '#111111'
  l.goals['2026-12-17'] = 'Delivery'
  r.goals[date] = 'Plant first'
  const { doc, conflict } = merge(b, l, r)
  assert.equal(conflict, false)
  assert.deepEqual(
    doc.tasks.map((t) => t.title),
    ['Harvest', 'Water', 'Plant peas', 'New'],
  )
  assert.equal(doc.tasks[2].priority, 3)
  assert.equal(doc.projects[0].name, 'My work')
  assert.equal(doc.projects[0].color, '#111111')
  assert.equal(doc.goals[date], 'Plant first')
  assert.equal(doc.goals['2026-12-17'], 'Delivery')
})
test('concurrent completion wins over starting and scheduling stays coherent', () => {
  const { b, l, r } = copies()
  const done = apply(
    l,
    [{ type: 'save', task: { ...l.tasks[0], status: 'done', date: '2026-12-13', time: '09:00' } }],
    now,
  )
  const start = apply(
    r,
    [{ type: 'save', task: { ...r.tasks[0], status: 'doing', date: '2026-12-14', time: '11:00' } }],
    now,
  )
  const { doc } = merge(b, done, start)
  assert.equal(doc.tasks[0].status, 'done')
  assert.ok(doc.tasks[0].finishedAt)
  assert.equal(doc.tasks[0].completed, true)
  assert.equal(doc.tasks[0].date, '2026-12-14')
  assert.equal(doc.tasks[0].time, '11:00')
  assert.equal(doc.farm.gardenUntil, done.farm.gardenUntil)
  const reopened = apply(
    { ...l, ...doc },
    [{ type: 'save', task: { ...doc.tasks[0], status: 'todo' } }],
    now,
  )
  assert.equal(merge(doc, reopened, doc).doc.tasks[0].status, 'todo')
})
test('conflicting free text keeps both versions, flags the archive and does not duplicate after convergence', () => {
  const { b, l, r } = copies()
  r.tasks[0].notes = 'Red'
  l.tasks[0].notes = 'Green'
  r.tasks[0].title = 'one'
  l.tasks[0].title = 'two'
  r.goals[date] += ' a'
  l.goals[date] += ' b'
  const { doc, conflict } = merge(b, l, r)
  assert.ok(conflict)
  assert.match(doc.tasks[0].notes, /Red.*Green.*two/s)
  assert.equal(doc.tasks[0].title, 'one')
  assert.equal(doc.goals[date], 'Tend garden a\nb')
  assert.ok(equal(merge(r, r, doc).doc, doc))
})
test('deletes beat unchanged copies, edits survive deletes and missing projects cannot orphan tasks', () => {
  const { b, l, r } = copies()
  r.tasks.splice(0, 2)
  r.projects.shift()
  delete r.goals[date]
  l.tasks[0].notes = 'Keep this'
  for (const [a, c] of [
    [l, r],
    [r, l],
  ]) {
    const { doc, conflict } = merge(b, a, c)
    assert.ok(conflict)
    assert.equal(doc.tasks.length, 2)
    assert.ok(doc.tasks.some((t) => t.notes === 'Keep this'))
    assert.ok(doc.tasks.every((t) => t.project === ''))
    assert.deepEqual(doc.goals, {})
  }
})
test('concurrent farms retain a single timeline and charge companion purchases only once', () => {
  const { b, l, r } = copies()
  b.farm.coins = l.farm.coins = r.farm.coins = 500
  l.farm = advance(l.farm, now + 250000)
  r.farm.upgrades = ['cat']
  r.farm.coins -= 100
  const merged = merge(b, l, r).doc
  assert.equal(merged.farm.coins, l.farm.coins - 100)
  assert.deepEqual(merged.farm.upgrades, ['cat'])
  assert.equal(merged.farm.turn, l.farm.turn)
  assert.ok(equal(merge(r, r, merged).doc, merged))
  r.farm.paused = true
  assert.ok(merge(b, l, r).doc.farm.paused)
})
test('newer drafts, failed disk writes, malformed data and invalid histories cannot trigger uploads', async () => {
  const data = workspace(),
    server = crypto.randomUUID()
  const channel: Channel = {
    server,
    current: () => ({ data, blocked: true }),
    request: async (a) => {
      assert.equal(a, 'read')
      return { server, head: null, accepted: false }
    },
    commit: async () => {
      throw new Error('disk full')
    },
  }
  assert.equal(await synchronize(channel), false)
  channel.current = () => ({ data })
  await assert.rejects(synchronize(channel), /disk full/)
  for (const doc of [
    undefined,
    {},
    { ...shared(data), tasks: [data.tasks[0], data.tasks[0]] },
    { ...shared(data), future: 1 },
    { ...shared(data), farm: { ...data.farm, world: {} } },
  ]) {
    await assert.rejects(
      synchronize({
        ...channel,
        request: async () => ({ server, head: crypto.randomUUID(), accepted: false, doc }),
      }),
      /sync data|history/,
    )
  }
  await assert.rejects(
    synchronize({ ...channel, current: () => ({ data, checkpoint: { broken: true } }) }),
    /sync data/,
  )
})
test('1000 randomized independent edit and delete sequences keep every surviving ID once', () => {
  let seed = 77
  const coin = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 31
  const b = workspace()
  for (let i = 0; i < 1000; i++) {
    const edit = (d: Data, key: 'title' | 'notes') => {
      const tasks = d.tasks.filter(coin).map((t) => (coin() ? { ...t, [key]: 'Changed' } : t))
      if (coin()) tasks.reverse()
      tasks.splice(coin(), 0, { ...fresh(''), title: 'Added' })
      return { ...d, tasks }
    }
    const l = edit(b, 'title'),
      r = edit(b, 'notes')
    const { doc } = merge(b, l, r)
    const ids = new Set(doc.tasks.map((t) => t.id))
    assert.equal(ids.size, doc.tasks.length)
    for (const t of [...l.tasks, ...r.tasks]) {
      if (t.title === 'Changed' || t.notes || t.title === 'Added') assert.ok(ids.has(t.id))
    }
    assert.ok(equal(merge(r, r, doc).doc, doc))
  }
})

test('oversized data never creates an unretryable outbox entry', async () => {
  const data = workspace(),
    server = crypto.randomUUID()
  data.tasks[0].notes = 'x'.repeat(8 * 1024 * 1024)
  let saved = 0
  const channel: Channel = {
    server,
    current: () => ({ data }),
    request: async (action, body) =>
      action === 'read'
        ? { server, accepted: false, head: null }
        : { head: (body as { id: string }).id },
    commit: async () => {
      saved++
    },
  }
  await assert.rejects(synchronize(channel), /8 MiB/)
  assert.equal(saved, 0)
  data.tasks[0].notes = 'small'
  await synchronize(channel)
  assert.equal(saved, 2)
})

test('a renamed starter project beats the unedited default when joining', () => {
  const a = workspace(),
    b = workspace()
  a.projects[0].name = 'Studio'
  assert.equal(merge(undefined, a, b).doc.projects[0].name, 'Studio')
  assert.equal(merge(undefined, b, a).doc.projects[0].name, 'Studio')
})
