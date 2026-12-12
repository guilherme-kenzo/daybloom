import { test, expect } from '@playwright/test'
import { service } from './sync/server'
import { clearSamples, starter, fresh, day } from '../src/model'
import { shared } from '../src/merge'

// Exercise the real settings and scheduler, with an in-memory stand-in for
// Tauri's file dialogs and per-device disk. HTTP goes to the Rust binary.
test('connect, merge, persist a checkpoint, defer during edits, retry, export and disconnect', async ({
  page: p,
}) => {
  test.setTimeout(45000)
  const s = await service()
  try {
    const remote = clearSamples(starter())
    remote.tasks = [{ ...fresh(day()), title: 'Remote work' }]
    await s.request('write', {
      server: s.server,
      parent: null,
      id: crypto.randomUUID(),
      doc: shared(remote),
    })
    let disk = '',
      connected = false,
      down = false,
      exported = ''
    const backups: string[] = []
    await p.exposeFunction('nativeBridge', async (action: string, args: Record<string, string>) => {
      switch (action) {
        case 'pip_profile':
          return { profile: { enabled: false, shell: false }, available: [] }
        case 'load':
          return disk || null
        case 'save':
          disk = args.data
          if (args.backup) backups.push(args.backup)
          return
        case 'sync_settings':
          return connected ? { url: s.url, server: s.server } : null
        case 'sync_connect':
          if (args.url !== s.url || args.token !== s.token) throw Error('Access denied')
          connected = true
          return { url: s.url, server: s.server }
        case 'sync_request':
          if (down) throw Error('Server unreachable')
          return s.request(args.action, args.body as unknown as object)
        case 'sync_disconnect':
          connected = false
          return
        case 'export_workspace':
          exported = args.data
          return true
        default:
          throw Error('Unexpected bridge call ' + action)
      }
    })
    await p.addInitScript(() =>
      Object.assign(window, {
        isTauri: true,
        __TAURI_INTERNALS__: { invoke: (window as unknown as { nativeBridge: unknown }).nativeBridge },
      }),
    )
    const button = (name: string) => p.getByRole('button', { name, exact: true })
    const click = async (name: string) => button(name).click()
    const sync = p.getByRole('region', { name: 'Workspace sync' })
    await p.goto('/')
    await click('Settings')
    await click('Set up')
    await p.getByLabel('Server URL').fill(s.url)
    await p.getByLabel('Access token').fill('incorrect')
    await click('Connect & merge')
    await expect(sync).toContainText('Access denied')
    await p.getByLabel('Access token').fill(s.token)
    await click('Connect & merge')
    await expect(sync).toContainText('Synced at')
    expect(disk).not.toContain(s.token)
    expect(JSON.parse(disk).sync.base).toBeTruthy()
    expect(backups.length).toBeGreaterThan(0)
    await click('Export backup')
    await expect.poll(() => exported).not.toBe('')
    expect(JSON.parse(exported).sync).toBeUndefined()
    expect(exported).not.toContain(s.token)
    await p.keyboard.press('Escape')
    await expect(button('Remote work')).toBeVisible()
    await p.reload()
    await click('Remote work')
    await p.getByLabel('Notes', { exact: true }).fill('Keep draft')
    const latest = await s.request('read', {})
    latest.doc.tasks[0].priority = 3
    await s.request('write', {
      server: s.server,
      parent: latest.head,
      id: crypto.randomUUID(),
      doc: latest.doc,
    })
    await p.evaluate(() => window.dispatchEvent(new Event('online')))
    await p.waitForTimeout(1200)
    await expect(p.getByLabel('Notes', { exact: true })).toHaveValue('Keep draft')
    await click('Save changes')
    await expect
      .poll(async () => (await s.request('read', {})).doc.tasks[0].notes, { timeout: 13000 })
      .toBe('Keep draft')
    expect(JSON.parse(disk).tasks[0].priority).toBe(3)
    down = true
    await click('Settings')
    await click('Manage')
    await click('Sync now')
    await expect(sync).toContainText('Local saves continue')
    down = false
    await click('Sync now')
    await expect(sync).toContainText('Synced at')
    await click('Disconnect')
    await expect(sync).toContainText('Connect & merge')
    expect(connected).toBe(false)
    expect(JSON.parse(disk).tasks[0].notes).toBe('Keep draft')
  } finally {
    await s.close()
  }
})
