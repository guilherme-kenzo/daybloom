import { test } from 'node:test'
import assert from 'node:assert/strict'
import { starter } from '../src/model'
import { streamUrl, defaultStation, presets } from '../src/stations'
import { decode } from '../src/storage'
import { shared } from '../src/merge'

test('validate direct radio links without imposing a file extension', () => {
  for (const invalid of [
    '',
    'example.com',
    'http://',
    'https:///bad',
    'https://a b.test',
    'https://a\\b',
    'http://user:secret@host',
    'ftp://stream.net/live',
    'file:///tmp/a',
    'javascript:alert(1)',
    'data:audio/mp3,AAA',
  ])
    assert.equal(streamUrl(invalid), null)
  assert.equal(
    streamUrl(' HTTPS://Radio.Example:443/live?x=A%20B&key=2 ')?.href,
    'https://radio.example/live?x=A%20B&key=2',
  )
  assert.equal(streamUrl('http://127.0.0.1:8000/live')?.port, '8000')
})

test('local stations survive backup and stay out of sync, and old workspaces load', () => {
  const d = starter()
  const old = decode(JSON.stringify({ ...d, station: 3, customStations: undefined }))
  assert.deepEqual(old.customStations, [])
  assert.equal(old.station, 3)
  d.customStations = [{ name: 'Night', url: 'https://host.example/night?ticket=123' }]
  d.station = presets.length
  const loaded = decode(JSON.stringify(d))
  assert.deepEqual(loaded.customStations, d.customStations)
  assert.equal(loaded.station, d.station)
  assert.equal(JSON.stringify(shared(loaded)).includes('ticket'), false)
  assert.equal(decode(JSON.stringify({ ...d, station: 999 })).station, defaultStation)
  assert.throws(() =>
    decode(JSON.stringify({ ...d, customStations: [{ name: 'X', url: 'file:///a' }] })),
  )
})
