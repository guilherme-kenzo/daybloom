import { createServer } from 'node:https'
import { spawn } from 'node:child_process'
import { timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const max = 8 * 1024 * 1024 + 1024
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const routes = new Set(['profile', 'preferences', 'ask', 'cancel'])

// Only expose Pip's typed model. Nothing here
// accepts a target address, program, environment or command from the phone.
export function gateway({ root, dir }) {
  const pairing = read(join(dir, 'phone.daybloom'))
  const secret = Buffer.from('Bearer ' + pairing.token)
  const server = createServer({
    key: readFileSync(join(dir, 'tls.key')),
    cert: readFileSync(join(dir, 'tls.crt')),
    minVersion: 'TLSv1.2',
    requestTimeout: 30000,
    headersTimeout: 10000,
  })
  server.maxConnections = 12
  let agent = null
  server.on('request', async (req, res) => {
    const send = (code, body = '{}') => {
      if (!res.writableEnded && !res.destroyed)
        res
          .writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
          .end(body)
    }
    const action = req.url.slice(4)
    if (req.method !== 'POST' || !req.url.startsWith('/v1/') || !routes.has(action)) return send(404)
    const token = Buffer.from(req.headers.authorization || '')
    if (token.length !== secret.length || !timingSafeEqual(secret, token)) return send(401)
    if (Number(req.headers['content-length']) > max) return send(413)
    try {
      const parts = []
      let length = 0
      for await (const chunk of req) {
        if ((length += chunk.length) > max) return send(413)
        parts.push(chunk)
      }
      const raw = Buffer.concat(parts)
      let args
      try {
        args = JSON.parse(raw)
      } catch {
        return send(400)
      }
      if (!args || Array.isArray(args) || typeof args !== 'object') return send(400)
      if (action === 'cancel') {
        agent?.stop()
        return send(200)
      }
      if (agent && action !== 'profile') return send(429)
      const child = spawn(join(dir, 'daybloom'), ['--mobile-pip'], {
        env: { ...process.env, DAYBLOOM_ROOT: root },
        cwd: dir,
        stdio: ['pipe', 'pipe', 'ignore'],
        detached: true,
      })
      const stop = () => {
        if (child.pid && child.exitCode === null && child.signalCode === null) {
          try {
            process.kill(-child.pid, 'SIGTERM')
          } catch {}
        }
      }
      if (action !== 'profile') agent = { child, stop }
      const timer = setTimeout(stop, action === 'ask' ? 185000 : 12000)
      res.on('close', () => {
        if (!res.writableEnded) stop()
      })
      let result = ''
      child.stdout.setEncoding('utf8').on('data', (s) => {
        result += s
        if (result.length > max) stop()
      })
      child.once('error', () => send(502))
      child.once('close', (code) => {
        clearTimeout(timer)
        if (agent?.child === child) agent = null
        if (code === 0) send(200, result)
        else send(502)
      })
      child.stdin
        .on('error', () => {})
        .end(JSON.stringify({ action, context: args.context, profile: args.profile }))
    } catch {
      send(502)
    }
  })
  return server
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = fileURLToPath(new URL('.', import.meta.url))
  const root = join(dir, '..')
  const { hostname, port } = new URL(read(join(dir, 'phone.daybloom')).url)
  const [first, second] = hostname.split('.').map(Number)
  if (first !== 100 || !(second >= 64 && second <= 127))
    throw Error('A private Tailscale address is required')
  gateway({ dir, root }).listen(Number(port), hostname)
}
