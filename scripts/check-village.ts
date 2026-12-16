// Explicit live smoke test. Uses a fresh synthetic farm, never reads or writes the planner.
import { createHash, randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { newFarm, advance } from '../src/farm'
import { Routine } from '../src/game/autoplay'
import { scene, planSchema, approved } from '../src/game/village'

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
for (let i = 0; i < 3; i++) {
  const jobs = new Routine(farm).options()
  const input = { op: 'plan', scene: scene(farm, jobs) }
  const [a, b] = await Promise.all([request(input), request(input)])
  assert.ok(a.plan || b.plan, 'Unexpected states ' + a.state + ' and ' + b.state)
  const plan = planSchema.parse(a.plan ?? b.plan)
  assert.ok(approved(plan, jobs))
  const beforeReplay = await status()
  assert.deepEqual(plan, (await request(input)).plan)
  assert.equal((await status()).used, beforeReplay.used)
  if (i > 0) assert.ok(plan.beats[0].recalled.length > 0)
  farm.village = { enabled: true, changed: 1, plan }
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
assert.ok(end.used - start.used >= entries.length)
assert.ok(entries.length >= 6 && entries.length <= 9)
console.log(
  'Calls',
  end.used - start.used,
  'saved memories',
  entries.length,
  'USD',
  end.cost - start.cost,
)
