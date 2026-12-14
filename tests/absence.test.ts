import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance, newFarm, note } from '../src/farm'
import { recap, idleAfter, visit } from '../src/absence'

test('only real valley events since the last interaction appear in a return note', () => {
  const f = newFarm(1000),
    start = visit(f, 2000)
  note(f, 'Previously', 1900)
  note(f, 'Picked berries.', 3000)
  note(f, 'Picked berries.', 5500)
  note(f, 'Finished “Should be private” · Rain', 8000)
  note(f, 'Started “Check notes”.', 8500)
  f.world.history.unshift('Spring 2 · The boats returned.')
  assert.equal(recap(start, f, 2000 + idleAfter - 1), null)
  assert.deepEqual(recap(start, f, 2000 + idleAfter)?.lines, [
    'Spring 2 · The boats returned.',
    'Picked berries. ×2',
  ])
  assert.equal(recap(start, newFarm(10000), idleAfter * 2), null)
})
test('long absences keep a readable number of highlights and paused farms stay quiet', () => {
  const f = newFarm(1000),
    start = visit(f, 1000)
  const now = 1000 + 24 * 60 * 60000
  const next = advance(f, now)
  const report = recap(start, next, now)!
  assert.ok(report.lines.length > 0 && report.lines.length <= 7)
  assert.equal(recap(start, advance({ ...f, paused: true }, now), now), null)
  assert.equal(recap(visit(next, now), next, now + idleAfter), null)
})
