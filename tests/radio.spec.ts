import { test, expect, type Page } from '@playwright/test'
import { createServer } from 'node:http'
import { once } from 'node:events'

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
async function add(p: Page, url: string, name?: string) {
  await p.locator('.station').click()
  await click(p, 'Add station')
  await expect(p.getByLabel('Stream URL')).toBeFocused()
  await p.getByLabel('Stream URL').fill(url)
  if (name) await p.getByLabel('Station name').fill(name)
  await click(p, 'Add station')
}
async function remove(p: Page, name: string) {
  await p.locator('.station').click()
  await click(p, 'Edit ' + name)
  await click(p, 'Remove')
  await click(p, 'Confirm removal')
}

test('add by URL, validate, change, navigate, restore selection and remove stations at minimum window size', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 900, height: 630 })
  await p.goto('/')
  await add(p, 'javascript:alert(1)')
  await expect(p.getByRole('alert')).toContainText('https://')
  await p.getByLabel('Stream URL').fill('https://STREAM.LAUT.FM:443/lofi')
  await click(p, 'Add station')
  await expect(p.getByRole('alert')).toContainText('already saved')
  await p.getByLabel('Stream URL').fill('https://www.garden.example/radio?x=1')
  await p.keyboard.press('Enter')
  await expect(p.locator('.station')).toHaveText('garden.example')
  await expect(p.locator('audio')).not.toHaveAttribute('src')
  await add(p, 'https://garden.example/2', 'Birdsong')
  await click(p, 'Next station')
  await expect(p.locator('.station')).toHaveText('Stream Africa')
  await click(p, 'Previous station')
  await expect(p.locator('.station')).toHaveText('Birdsong')
  await remove(p, 'garden.example')
  await expect(p.locator('.station')).toHaveText('Birdsong')
  await p.locator('.station').click()
  await click(p, 'Edit Birdsong')
  await p.getByLabel('Station name').fill('Evening')
  await p.getByLabel('Stream URL').fill('https://example.org/live')
  await click(p, 'Save changes')
  await p.reload()
  await expect(p.locator('.station')).toHaveText('Evening')
  await p.locator('.station').click()
  await click(p, 'Edit Evening')
  await expect(p.getByLabel('Stream URL')).toHaveValue('https://example.org/live')
  await p.keyboard.press('Escape')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await remove(p, 'Evening')
  await expect(p.locator('.station')).toHaveText('FluxFM Chillhop')
  await p.reload()
  await p.locator('.station').click()
  await expect(p.locator('.station-row')).toHaveCount(4)
})

test('play a direct HTTP audio stream, retune while playing, handle a failed stream, retry and stop', async ({
  page: p,
}) => {
  // Twenty seconds of silent PCM. Serve actual bytes and handle the byte
  // range requests that WebKit makes when opening a media stream.
  const wave = Buffer.alloc(44 + 20 * 16000)
  wave.write('RIFF')
  wave.writeUInt32LE(wave.length - 8, 4)
  wave.write('WAVEfmt ', 8)
  wave.writeUInt32LE(16, 16)
  wave.writeUInt16LE(1, 20)
  wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(8000, 24)
  wave.writeUInt32LE(16000, 28)
  wave.writeUInt16LE(2, 32)
  wave.writeUInt16LE(16, 34)
  wave.write('data', 36)
  wave.writeUInt32LE(wave.length - 44, 40)
  const hits: string[] = []
  let fail = true
  const server = createServer((req, res) => {
    hits.push(req.url!)
    if (req.url === '/second' && fail) {
      res.writeHead(404).end()
      return
    }
    const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/)
    const from = range ? Number(range[1]) : 0,
      to = range?.[2] ? Math.min(Number(range[2]), wave.length - 1) : wave.length - 1
    if (from >= wave.length) {
      res.writeHead(416).end()
      return
    }
    res.writeHead(range ? 206 : 200, {
      'Content-Type': 'audio/wav',
      'Content-Length': to - from + 1,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      ...(range ? { 'Content-Range': 'bytes ' + from + '-' + to + '/' + wave.length } : {}),
    })
    res.end(wave.subarray(from, to + 1))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const base = 'http://127.0.0.1:' + (server.address() as { port: number }).port
    await p.goto('/')
    await add(p, base + '/first?radio=1', 'First')
    expect(hits).toHaveLength(0)
    await click(p, 'Play radio')
    await expect(p.locator('.radio')).toHaveClass(/playing/)
    expect(hits).toContain('/first?radio=1')
    await add(p, base + '/second', 'Second')
    await expect(p.locator('.radio-label')).toHaveText('Stream unavailable')
    fail = false
    await click(p, 'Play radio')
    await expect(p.locator('.radio')).toHaveClass(/playing/)
    await click(p, 'Previous station')
    await expect(p.locator('audio')).toHaveAttribute('src', base + '/first?radio=1')
    await expect(p.locator('.radio')).toHaveClass(/playing/)
    await remove(p, 'First')
    await expect(p.locator('audio')).not.toHaveAttribute('src')
    await expect(p.locator('.radio')).toHaveClass(/idle/)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
