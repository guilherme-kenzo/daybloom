import assert from 'node:assert/strict'
import test from 'node:test'
import { request } from 'node:https'
import { setup } from './fixture'
import { existsSync } from 'node:fs'

test('Pip uses independent credentials and cannot proxy workspace sync', async (t) => {
  const f = await setup()
  t.after(f.close)
  const auth = (path: string, body: object = {}, token = f.token) =>
    new Promise<{ code: number; value: any }>((resolve, reject) => {
      const req = request(
        f.url + '/v1/' + path,
        {
          ca: f.cert,
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        },
        (res) => {
          let data = ''
          res.on('data', (s) => (data += s))
          res.on('end', () => resolve({ code: res.statusCode!, value: JSON.parse(data) }))
        },
      )
      req.on('error', reject)
      req.end(JSON.stringify(body))
    })
  assert.equal((await auth('profile', {}, f.sync.token)).code, 401)
  assert.equal((await auth('ask', {}, 'invalid')).code, 401)
  assert.equal((await auth('exec')).code, 404)
  assert.equal((await auth('read')).code, 404)
  assert.equal((await auth('write')).code, 404)
  assert.equal((await auth('cancel')).code, 200)
  if (existsSync('src-tauri/target/release/daybloom')) {
    const info = await auth('profile', { action: 'ask' })
    assert.equal(info.code, 200)
    assert.equal(info.value.profile.shell, false)
    const changed = await auth('preferences', {
      profile: { ...info.value.profile, shell: true, enabled: false },
    })
    assert.equal(changed.value.profile.shell, false)
    assert.equal(changed.value.profile.enabled, false)
    assert.equal((await auth('ask', { profile: info.value.profile, context: '{}' })).code, 502)
  }
})
