import { test, expect, type Page } from '@playwright/test'

test.use({ viewport: { width: 393, height: 820 }, hasTouch: true, isMobile: true })
const tap = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).tap()
const back = (p: Page) =>
  p.evaluate(() => {
    window.dispatchEvent(new Event('daybloom:back'))
  })
async function fits(p: Page) {
  expect(
    await p
      .locator('.workspace:visible,.dialog-inner:visible,.dock:visible')
      .evaluateAll((els) => els.map((e) => e.scrollWidth - e.clientWidth).filter((n) => n > 1)),
  ).toEqual([])
}
test('the farm shows the dusk landscape until its first frame is ready', async ({ page }) => {
  let release!: () => void
  const ready = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/valley/people.webp', async (route) => {
    await ready
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const canvas = page.locator('.valley-view')
  try {
    await expect(page.locator('.farm')).toHaveCSS('background-image', /dusk\.webp/)
    await expect(canvas).toHaveCSS('opacity', '0')
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  } finally {
    release()
  }
  await expect(canvas).toHaveCSS('opacity', '1')
})
test('phone schedule, future goal, filters and undo', async ({ page: p }) => {
  await p.goto('/')
  await tap(p, 'Upcoming')
  await tap(p, 'Next week')
  const date = await p.getByLabel('Jump to date').inputValue()
  await p.locator('button.goal').tap()
  await p.getByPlaceholder('What would make this a good day?').fill('Press flowers')
  await tap(p, 'Save goal')
  await tap(p, 'New task')
  await p.getByLabel('Task title').fill('Dry the leaves')
  await expect(p.getByLabel('Due date', { exact: true })).toHaveValue(date)
  await p.setViewportSize({ width: 360, height: 418 })
  await fits(p)
  await p.getByRole('combobox', { name: 'Priority', exact: true }).tap()
  await p.getByRole('option', { name: 'High', exact: true }).tap()
  await tap(p, 'Create task')
  await p.setViewportSize({ width: 393, height: 820 })
  await expect(p.locator('.goal-text')).toHaveText('Press flowers')
  await expect(p.locator('.task-title')).toHaveText('Dry the leaves')
  await tap(p, 'Options for Dry the leaves')
  await tap(p, 'Delete')
  await tap(p, 'Undo')
  await tap(p, 'Filter tasks')
  await p.getByRole('combobox', { name: 'Filter priority' }).tap()
  await p.getByRole('option', { name: 'High priority' }).tap()
  await expect(p.locator('.task-title')).toHaveText('Dry the leaves')
  await back(p)
  await fits(p)
})
test('phone farm, map, board, projects and station sheets', async ({ page: p }) => {
  await p.goto('/')
  await tap(p, 'Expand farm')
  await expect(p.locator('.dock')).toBeHidden()
  await p.locator('.almanac').tap()
  for (const tab of ['Map', 'Overview', 'Backpack', 'Neighbors', 'Diary', 'Letters']) {
    await tap(p, tab)
    await fits(p)
  }
  await back(p)
  await back(p)
  await tap(p, 'Hide farm')
  await tap(p, 'Show farm')
  await tap(p, 'Board')
  await expect(p.locator('.board .group')).toHaveCount(3)
  expect(await p.locator('.board').evaluate((b) => b.scrollWidth > b.clientWidth)).toEqual(true)
  await tap(p, 'More')
  await tap(p, 'New project')
  await p.getByLabel('Project name').fill('Roof garden')
  await tap(p, 'Create project')
  await expect(p.getByRole('heading', { name: 'Roof garden' })).toBeVisible()
  await tap(p, 'Radio')
  await p.locator('.station').tap()
  await tap(p, 'Add station')
  await p.getByLabel('Stream URL').fill('https://example.org/live')
  await tap(p, 'Add station')
  await expect(p.locator('.station')).toHaveText('example.org')
  await back(p)
  await fits(p)
})
test('native bridge keeps pairing and sync separate, supports shortcuts and chat history', async ({
  page: p,
}) => {
  const calls: string[] = []
  await p.exposeFunction('mobileTest', (method: string) => {
    calls.push(method)
    if (method === 'pip_pairing' || method === 'pair_pip') return true
    if (method === 'pip_profile')
      return { profile: { enabled: true, shell: false }, available: ['email'] }
    if (method === 'pip_chat_index') return []
    return null
  })
  await p.addInitScript(() => {
    const w = window as any
    w.DaybloomNative = {
      postMessage: async (raw: string) => {
        const { method, id } = JSON.parse(raw)
        const value = await w.mobileTest(method)
        w.DaybloomNative.onmessage({ data: JSON.stringify({ id, value }) })
      },
    }
  })
  await p.goto('/')
  await tap(p, 'More')
  await tap(p, 'Settings')
  await tap(p, 'Set up')
  await tap(p, 'Import sync settings')
  await expect.poll(() => calls.includes('pair')).toBeTruthy()
  await expect(p.locator('.sync-box button').first()).toBeEnabled()
  await back(p)
  await back(p)
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('daybloom:shortcut', { detail: 'pip' })))
  await expect(p.locator('.prompt textarea')).toBeEnabled()
  await tap(p, 'Chats')
  await expect(p.locator('.chat-library')).toBeVisible()
  await tap(p, 'New chat')
  await expect(p.locator('.chat-library')).toHaveCount(0)
  await tap(p, 'Customize Pip profile')
  await back(p)
  await expect(p.locator('.chat-options')).toHaveCount(0)
  await back(p)
  await expect(p.locator('dialog')).toHaveCount(0)
  expect(calls).not.toContain('sync_request')
})
