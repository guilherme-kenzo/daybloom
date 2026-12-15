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
    if (method === 'pip_server') return { host: 'Test host', url: 'https://private.example' }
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

test('coming up, board tabs, retained farm preference and shared drafts', async ({ page: p }) => {
  await p.goto('/')
  await tap(p, 'Hide farm')
  await p.reload()
  await expect(p.getByRole('button', { name: 'Show farm' })).toBeVisible()
  await tap(p, 'Complete Pick up groceries')
  await p.locator('.ahead button').first().tap()
  await expect(p.locator('.task-title')).toHaveText('Plan next week’s sprint')
  await tap(p, 'Today')
  await tap(p, 'Board')
  await p.locator('.column-tabs button').last().tap()
  await expect(p.locator('.column-tabs button').last()).toHaveAttribute('aria-pressed', 'true')
  await tap(p, 'New task')
  await p.getByLabel('Task title').fill('Do not overwrite')
  await p.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent('daybloom:share', { detail: 'Check this note\nhttps://example.org' }),
    ),
  )
  await expect(p.getByLabel('Task title')).toHaveValue('Do not overwrite')
  await tap(p, 'Cancel')
  await expect(p.getByLabel('Task title')).toHaveValue('Check this note')
  await expect(p.getByLabel('Notes')).toHaveValue('https://example.org')
  await tap(p, 'Cancel')
  await expect(p.locator('.task-title', { hasText: 'Check this note' })).toHaveCount(0)
})
test('swiping a title completes or defers without opening the editor, and undo works', async ({
  page: p,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Uses the Android touch protocol')
  await p.goto('/')
  const session = await p.context().newCDPSession(p)
  const task = p.locator('.task-title', { hasText: 'Pick up groceries' })
  await expect(task).toBeVisible()
  await p.evaluate(async () => {
    await document.fonts.ready
  })
  async function swipe(direction: number) {
    await expect(
      p.locator('[data-status="todo"] .task-title', { hasText: 'Pick up groceries' }),
    ).toBeVisible()
    await task.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await expect(task).toBeInViewport({ ratio: 1 })
    const rect = (await task.boundingBox())!
    const fire = (type: 'touchStart' | 'touchMove' | 'touchEnd', delta: number) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd'
            ? []
            : [{ x: rect.x + rect.width / 2 + direction * delta, y: rect.y + 12 }],
      })
    await fire('touchStart', 0)
    for (let i = 1; i <= 8; i++) await fire('touchMove', 14 * i)
    await fire('touchEnd', 0)
  }
  await swipe(1)
  await expect(p.locator('.toast')).toContainText('Task complete')
  await expect(
    p.locator('[data-status="done"] .task-title', { hasText: 'Pick up groceries' }),
  ).toBeVisible()
  await expect(p.locator('dialog')).toHaveCount(0)
  // Keep low-level touch injection scoped to the swipe. A second CDP
  // sequence immediately after the first may be consumed by Chromium.
  await p.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(p.locator('.toast')).toHaveCount(0)
  await swipe(-1)
  await expect(task).toHaveCount(0)
  // Keep low-level touch injection scoped to the swipe. A second CDP
  // sequence immediately after the first may be consumed by Chromium.
  await p.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(p.locator('.toast')).toHaveCount(0)
  await expect(task).toHaveCount(1)
})
test('the foreground can go idle and the diary preserves the return note', async ({ page: p }) => {
  await p.clock.install()
  await p.goto('/')
  await expect(p.locator('.farm')).toHaveAttribute('data-presence', 'active')
  await p.clock.fastForward(6 * 60000)
  await expect(p.locator('.farm')).toHaveAttribute('data-presence', 'idle')
  await p.keyboard.press('Shift')
  await expect(p.locator('.farm')).toHaveAttribute('data-presence', 'active')
  await tap(p, 'While you were away')
  await expect(p.locator('.recaps li').first()).toBeVisible()
  const lines = await p.locator('.recaps li').allTextContents()
  await p.reload()
  await tap(p, 'More')
  await tap(p, 'Farm journal')
  await tap(p, 'Diary')
  await expect(p.locator('.recaps li')).toHaveText(lines)
})
test('dictation appends to a draft, updates wait for consent and Android handles installation', async ({
  page: p,
}) => {
  const calls: string[] = []
  let installed = false
  await p.exposeFunction('mobileTest', (method: string) => {
    calls.push(method)
    if (method === 'pip_profile') return { profile: { enabled: false, shell: false }, available: [] }
    if (method === 'pip_chat_index') return []
    if (method === 'dictate') return 'plantar flores amanhã'
    if (method === 'update_check' && !installed) return { version: '1.0.0', notes: 'New seeds.' }
    if (method === 'update_install') {
      installed = true
      return 'installer'
    }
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
  await tap(p, 'Ask Pip')
  await p.locator('.prompt textarea').fill('Quero')
  await tap(p, 'Dictate a message')
  await tap(p, 'Start')
  await expect(p.locator('.prompt textarea')).toHaveValue('Quero plantar flores amanhã')
  expect(calls).not.toContain('ask_agent')
  await back(p)
  await tap(p, 'More')
  await tap(p, 'Settings')
  await tap(p, 'Check for updates')
  await expect(p.locator('.updates')).toContainText('New seeds.')
  expect(calls).not.toContain('update_install')
  await tap(p, 'Download and install')
  await expect(p.locator('.updates')).toContainText('Confirm in the Android installer')
  await tap(p, 'Check for updates')
  await expect(p.locator('.updates')).toContainText('up to date')
})

test('Pip connections can be tested or switched without losing the paired host or enabling sync', async ({
  page: p,
}) => {
  const calls: string[] = []
  await p.exposeFunction('recordPair', (method: string) => {
    calls.push(method)
  })
  await p.addInitScript(() => {
    const w = window as any
    let connected = false
    w.DaybloomNative = {
      postMessage: async (raw: string) => {
        const { method, id } = JSON.parse(raw)
        await w.recordPair(method)
        let error = '',
          value: unknown = null
        if (method === 'scan_pip') {
          connected = true
          value = { host: 'Home', url: 'https://pip.example', device: 'abcdef0123456789' }
        } else if (method === 'pair_pip') error = 'Wrong pairing file.'
        else if (method === 'pip_disconnect') connected = false
        else if (method === 'pip_profile') {
          if (!connected) error = 'Connect Pip under Settings → Pip to chat.'
          else
            value = { profile: { enabled: true, shell: false, telegram: true }, available: ['telegram'] }
        }
        w.DaybloomNative.onmessage({ data: JSON.stringify({ id, value, error }) })
      },
    }
  })
  await p.goto('/')
  await tap(p, 'More')
  await tap(p, 'Settings')
  const server = p.getByRole('region', { name: 'Pip server' })
  await tap(p, 'Connect Pip')
  await expect(server).toContainText('without a VPN')
  await tap(p, 'Scan QR')
  await expect(server).toContainText('Connected · pip.example')
  await tap(p, 'Test connection')
  await expect(server).toContainText('Server verified at')
  await tap(p, 'Manage')
  await expect(server).toContainText('Device ID · abcdef0123456789')
  await tap(p, 'Choose file')
  await expect(server).toContainText('Wrong pairing file')
  await expect(server).toContainText('Pip · Home')
  await fits(p)
  await tap(p, 'Disconnect Pip')
  await tap(p, 'Confirm disconnect')
  await expect(server.getByRole('button', { name: 'Connect Pip' })).toBeVisible()
  expect(
    calls.some(
      (m) => m === 'sync_disconnect' || m === 'sync_connect' || m === 'sync_request' || m === 'pair',
    ),
  ).toBe(false)
})
