import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { randomBytes, X509Certificate } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, symlinkSync } from 'node:fs'
import { resolve, join, dirname } from 'node:path'
import { gateway } from '../../android/mac/gateway.mjs'
import { service } from '../sync/server'
import { clearSamples, starter, day, fresh } from '../../src/model'
import { shared } from '../../src/merge'

export async function setup() {
  const sync = await service()
  const doc = clearSamples(starter())
  doc.tasks.push({ ...fresh(day()), title: 'Remote fixture' })
  await sync.request('write', {
    server: sync.server,
    doc: shared(doc),
    parent: null,
    id: crypto.randomUUID(),
  })
  const root = dirname(sync.db)
  const dir = join(root, 'mobile')
  mkdirSync(dir)
  writeFileSync(
    join(root, 'sync-connection.json'),
    JSON.stringify({ url: sync.url, token: sync.token, server: sync.server }),
  )
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-subj',
      '/CN=127.0.0.1',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      '-days',
      '1',
      '-keyout',
      'tls.key',
      '-out',
      'tls.crt',
    ],
    { cwd: dir, stdio: 'ignore' },
  )
  const cert = readFileSync(join(dir, 'tls.crt'))
  symlinkSync(resolve('src-tauri/target/release/daybloom'), join(dir, 'daybloom'))
  const token = randomBytes(32).toString('hex')
  const file = join(dir, 'phone.daybloom')
  writeFileSync(file, JSON.stringify({ token, server: sync.server }))
  const proxy = gateway({ root, dir })
  proxy.listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  const port = (proxy.address() as import('node:net').AddressInfo).port
  const url = 'https://127.0.0.1:' + port
  writeFileSync(
    file,
    JSON.stringify({
      token,
      url,
      server: sync.server,
      certificate: new X509Certificate(cert).raw.toString('base64'),
    }),
  )
  async function close() {
    proxy.close()
    await sync.close()
  }
  return { proxy, sync, token, cert, port, url, file, close }
}
