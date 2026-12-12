import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'

export const binary = resolve(
  'sync-server/target/release/daybloom-sync' + (process.platform === 'win32' ? '.exe' : ''),
)
export async function service() {
  const dir = mkdtempSync(join(tmpdir(), 'daybloom-test-'))
  const token = randomBytes(32).toString('hex')
  const db = join(dir, 'test.sqlite3')
  const env = { ...process.env, DAYBLOOM_DB: db, DAYBLOOM_TOKEN: token, DAYBLOOM_BIND: '127.0.0.1:0' }
  delete (env as NodeJS.ProcessEnv).DAYBLOOM_TOKEN_FILE
  let proc: ReturnType<typeof spawn>,
    url = ''
  async function start() {
    proc = spawn(binary, [], { env, stdio: ['ignore', 'pipe', 'inherit'] })
    const line = await Promise.race([
      once(proc.stdout!, 'data').then(([s]) => String(s)),
      once(proc, 'exit').then(() => {
        throw new Error('Sync server startup failed')
      }),
    ])
    url = 'http://' + line.trim().split(' ').at(-1)
  }
  async function stop() {
    if (proc.exitCode === null && proc.signalCode === null) {
      proc.kill('SIGKILL')
      await once(proc, 'exit')
    }
  }
  async function close() {
    await stop()
    rmSync(dir, { recursive: true, force: true })
  }
  const post = (action: string, body: object, key = token) =>
    fetch(url + '/v1/' + action, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  async function request(action: string, body: object) {
    const r = await post(action, body)
    if (r.status === 409) throw 'stale'
    if (!r.ok) throw new Error('HTTP ' + r.status)
    return r.json()
  }
  function cli(...args: string[]) {
    const r = spawnSync(binary, args, { env, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 })
    if (r.status) throw new Error(r.stderr)
    return r.stdout.trim()
  }
  await start()
  const { server } = await request('read', {})
  return {
    token,
    server: server as string,
    get url() {
      return url
    },
    db,
    env,
    get pid() {
      return proc.pid
    },
    start,
    stop,
    close,
    request,
    post,
    cli,
  }
}
