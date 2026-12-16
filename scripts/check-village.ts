// Explicit live smoke test. Uses a fresh synthetic farm, never reads or writes the planner.
import { createHash, randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { newFarm, advance } from '../src/farm'
import { Routine } from '../src/game/autoplay'
import { perception, agencyJob } from '../src/game/agency'
import { planSchema } from '../src/game/village'

if (!process.env.DAYBLOOM_LIVE_CONNECTION)
  throw new Error(
    'Set DAYBLOOM_LIVE_CONNECTION to the connection file. This check uses paid model calls.',
  )
const { url, token, server } = JSON.parse(readFileSync(process.env.DAYBLOOM_LIVE_CONNECTION, 'utf8'))
assert.ok(url.startsWith('https://'))
const credentials = createHash('sha256')
  .update('daybloom-village-v1:' + server + ':' + token)
  .digest('hex')
let farm = newFarm(randomInt(10000, 1000000000))
farm.village = { enabled: true, changed: 1 }
async function request(fields: object) {
  const response = await fetch(url + '/v1/village', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(38000),
    headers: { authorization: 'Bearer ' + credentials, 'content-type': 'application/json' },
    body: JSON.stringify({ farm: farm.started, server, ...fields }),
  })
  assert.equal(response.status, 200)
  return response.json()
}
const status = () => request({ op: 'status' })
const start = await status()
const seen = new Set<string>()
let expected = 0
for (let i = 0; i < 10; i++) {
  const input = { op: 'plan', scene: perception(farm) }
  const [a, second] = await Promise.all([request(input), request(input)])
  assert.ok(a.plan || second.plan, 'Unexpected states ' + a.state + ' and ' + second.state)
  const plan = planSchema.parse(a.plan ?? second.plan)
  assert.ok(agencyJob(farm, plan))
  const beforeReplay = await status()
  assert.deepEqual(plan, (await request(input)).plan)
  assert.equal((await status()).used, beforeReplay.used)
  const b = plan.beats[0]
  if (seen.has(b.actor)) assert.ok(b.recalled.length > 0)
  expected += b.to ? 2 : 1
  seen.add(b.actor)
  farm.village = { ...farm.village!, plan, receipt: undefined }
  const action = new Routine(farm).plan()
  farm = advance(farm, farm.last + action.duration)
  assert.ok(farm.village?.receipt)
  console.log(
    i,
    action.label,
    plan.beats.map((b) => [b.actor, b.action, b.line, b.recalled.length]),
    farm.village.receipt.outcome,
  )
  const confirm = { op: 'confirm', receipt: farm.village.receipt }
  assert.equal((await request(confirm)).state, 'saved')
  assert.equal((await request(confirm)).state, 'saved')
}
const { entries } = await request({ op: 'history' })
const end = await status()
assert.ok(end.used - start.used >= 10)
assert.equal(seen.size, 9)
assert.equal(entries.length, expected)
console.log(
  'Calls',
  end.used - start.used,
  'saved memories',
  entries.length,
  'USD',
  end.cost - start.cost,
)
