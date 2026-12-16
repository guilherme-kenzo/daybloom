import { test, expect } from '@playwright/test'
import { service } from './sync/server'
import { starter } from '../src/model'
import { shared } from '../src/merge'

test('living stories opt-in, active dialogue, cross-device save and memory book', async ({
  page: p,
}, info) => {
  const s = await service()
  try {
    const initial = starter()
    initial.farm.log.push({ text: 'Started “Confidential review”.', at: initial.farm.last })
    let disk = JSON.stringify(initial),
      plans = 0
    let confirmed = false
    const beats = [
      {
        actor: 'Pip',
        action: 'write_letter',
        to: 'Maple',
        params: { to: 'Maple' },
        goal: 'Check on the cherry tree',
        pace: 'steady',
        line: 'That seed coat is coming loose.',
        recalled: ['I found a pumpkin seed here.'],
      },
    ]
    const plan = { version: 2, turn: 0, id: crypto.randomUUID(), beats }
    await s.request('write', {
      server: s.server,
      parent: null,
      id: crypto.randomUUID(),
      doc: shared(initial),
    })
    await p.exposeFunction('nativeBridge', async (method: string, args: any) => {
      if (method === 'load') return disk
      if (method === 'save') {
        disk = args.data
        return
      }
      if (method === 'sync_settings') return { url: s.url, server: s.server }
      if (method !== 'sync_request') return null
      if (args.action !== 'village') return s.request(args.action, args.body)
      expect(JSON.stringify(args.body)).not.toContain('Confidential')
      const req = args.body
      if (req.op === 'status') return { state: 'ready', limit: 1800, used: plans, cost: 0.0003 }
      if (req.op === 'history')
        return {
          entries: confirmed
            ? [
                ...beats,
                { actor: 'Maple', action: 'heard', to: 'Pip', line: beats[0].line, recalled: [] },
              ]
                .filter((b) => !req.actor || b.actor === req.actor)
                .map((beat, i) => ({ beat, id: i + 1, text: 'Day 1 · Starling Farm', turn: 0 }))
            : [],
          more: false,
        }
      if (req.op === 'confirm') {
        confirmed = true
        return { state: 'saved' }
      }
      if (req.op === 'plan') {
        if (req.scene.turn > 0) return { state: 'limit' }
        expect(Object.keys(req.scene.actions).length).toBeGreaterThan(10)
        expect(req.scene.version).toBe(2)
        expect(req.scene.actor).toBe('Pip')
        plans++
        return { state: 'ready', plan }
      }
      throw Error('Unexpected request')
    })
    await p.addInitScript(() =>
      Object.assign(window, {
        isTauri: true,
        __TAURI_INTERNALS__: { invoke: (window as any).nativeBridge },
      }),
    )
    await p.clock.install()
    await p.goto('/')
    await p.locator('button.activity').click()
    await p.locator('.v-link').click()
    expect(plans).toBe(0)
    await p.getByRole('button', { name: 'Turn on', exact: true }).click()
    await expect(p.locator('.v-live')).toContainText('Check on the cherry tree')
    await p.locator('.v-live summary').click()
    await expect(p.locator('.v-live details p')).toBeVisible()
    await expect.poll(async () => (await s.request('read', {})).doc.farm.village?.plan?.id).toBe(plan.id)
    await p.setViewportSize({ width: 380, height: 790 })
    const dialog = p.locator('.dialog-inner')
    await expect(dialog).toBeVisible()
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await p.screenshot({ path: info.outputPath('village.png') })
    await p.reload()
    await expect(p.locator('.activity')).toContainText('Pip · write letter')
    expect(plans).toBe(1)
    await p.clock.fastForward(180000)
    await expect.poll(() => confirmed).toBe(true)
    await p.locator('button.activity').click()
    await expect(p.locator('.v-person')).toHaveCount(10)
    await expect(p.locator('.v-person').first()).toContainText('Bea')
    await p.locator('.v-person').first().locator('summary').click()
    await expect(p.locator('.v-person').first()).toContainText('35 coins')
    await p.screenshot({ path: info.outputPath('roster.png') })
    await p.locator('.v-link').click()
    await expect(p.locator('.v-card')).toContainText('Daily call limit')
    await expect(p.locator('.v-archive .v-moment')).toHaveCount(2)
    await p.getByRole('combobox', { name: 'Read memories of' }).click()
    await p.getByRole('option', { name: 'Maple' }).click()
    await expect(p.locator('.v-archive .v-moment')).toHaveCount(1)
    await p.getByRole('button', { name: 'Turn off', exact: true }).click()
    await expect.poll(() => JSON.parse(disk).farm.village.enabled).toBe(false)
    expect(JSON.parse(disk).farm.turn).toBe(1)
  } finally {
    await s.close()
  }
})
