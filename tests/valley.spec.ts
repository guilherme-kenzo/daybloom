import { test, expect, type Page } from '@playwright/test'
const save = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('daybloom.v1')!).farm)
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
test.beforeEach(async ({ page: p }) => {
  // Simulate a returning user whose last screen in v0.2 was the standalone game.
  await p.addInitScript(() => localStorage.setItem('daybloom.start', 'valley'))
  await p.goto('/')
  await expect(p.getByRole('heading', { name: 'Today' })).toBeVisible()
  await expect(p.locator('.farm canvas')).toBeVisible()
})
test('the task list and board each have a single automatic valley header', async ({ page: p }) => {
  await expect(
    p.getByRole('button', { name: /Play valley|Back to tasks|Auto play|Expand farm/ }),
  ).toHaveCount(0)
  await expect(p.locator('.farm canvas')).toHaveCount(1)
  const rendered = () =>
    p.locator('.farm canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL().length)
  await expect.poll(rendered).toBeGreaterThan(100000)
  const first = await rendered()
  await expect.poll(rendered).not.toEqual(first)
  await click(p, 'Board')
  await expect(p.locator('.board')).toBeVisible()
  await expect(p.locator('.farm canvas')).toHaveCount(1)
  expect((await save(p)).turn).toEqual(0)
  await p.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('daybloom.v1')!)
    data.farm.last = Date.now() - 140000
    localStorage.setItem('daybloom.v1', JSON.stringify(data))
  })
  await p.reload()
  await expect.poll(async () => (await save(p)).world.stats.harvest).toEqual(1)
  expect((await save(p)).turn).toEqual(1)
  await p.reload()
  await expect(p.locator('.board')).toBeVisible()
  expect((await save(p)).world.stats.harvest).toBe(1)
})
test('completing a task brings rain, undo restores the forecast and shortcuts stay in the planner', async ({
  page: p,
}) => {
  await click(p, 'Complete Pick up groceries')
  await expect(p.locator('.garden-weather')).toHaveText('Soft rain')
  await expect(p.locator('.reward')).toContainText('rain')
  await expect(p.locator('.multiplier')).toHaveCount(0)
  await expect.poll(async () => (await save(p)).world.stats.tasks).toBe(1)
  await click(p, 'Undo')
  await expect(p.locator('.garden-weather')).toHaveCount(0)
  await expect(p.locator('.reward')).toHaveCount(0)
  await p.keyboard.press('Control+n')
  const input = p.getByLabel('Task title')
  await input.pressSequentially('wasd bjmp 123')
  await expect(input).toHaveValue('wasd bjmp 123')
  await p.keyboard.press('Escape')
  await click(p, 'Farm journal')
  await expect(p.locator('.story-card')).toContainText('A fresh start')
  await click(p, 'Backpack')
  await expect(p.locator('.pack-grid').last()).toContainText('Pumpkin')
  await click(p, 'Neighbors')
  await expect(p.locator('.neighbor-row')).toHaveCount(4)
  await click(p, 'Diary')
  await expect(p.getByRole('dialog')).toContainText('Recent activity')
})
test('the valley continues offscreen, pauses on request and resumes on its own after reload', async ({
  page: p,
}) => {
  await p.clock.install()
  await p.reload()
  await click(p, 'Hide farm')
  await expect(p.locator('.farm')).toHaveCount(0)
  await p.clock.fastForward(150000)
  await expect.poll(async () => (await save(p)).turn).toBeGreaterThanOrEqual(1)
  await click(p, 'Show farm')
  await click(p, 'Pause farm')
  await p.reload()
  await expect(p.locator('.activity')).toContainText('Farm paused')
  const state = await save(p)
  await p.waitForTimeout(500)
  expect((await save(p)).turn).toBe(state.turn)
  await click(p, 'Resume farm')
  await p.clock.fastForward(150000)
  await expect.poll(async () => (await save(p)).turn).toBeGreaterThan(state.turn)
})
test('no intervention is needed at night, in the mines, at the market or after the festival', async ({
  page: p,
}) => {
  await p.evaluate(async () => {
    const data = JSON.parse(localStorage.getItem('daybloom.v1')!)
    const { advance } = await import('/src/farm.ts' as string)
    data.farm.last = data.farm.progressAt = Date.now() - 32 * 3600000
    for (let i = 0; i < 32; i++) data.farm = advance(data.farm, data.farm.last + 3600000)
    localStorage.setItem('daybloom.v1', JSON.stringify(data))
  })
  await p.reload()
  await expect.poll(async () => (await save(p)).world.chapter).toBe(8)
  const farm = await save(p)
  expect(farm.world.stats.festival).toBeGreaterThanOrEqual(1)
  expect(farm.world.stats.item31).toBe(5)
  expect(farm.world.stats.fish).toBeGreaterThanOrEqual(2)
  expect(farm.world.stats.sale).toBeGreaterThanOrEqual(3)
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.getByRole('heading', { name: 'Today' })).toBeVisible()
  await click(p, 'Farm journal')
  await expect(p.locator('.story-card')).toContainText('Ferry route')
})
test('the live map follows a crossing and the letter album keeps the story after reload', async ({
  page: p,
}) => {
  await p.evaluate(async () => {
    const { Routine } = await import('/src/game/autoplay.ts' as string)
    const data = JSON.parse(localStorage.getItem('daybloom.v1')!)
    const r = new Routine(data.farm)
    for (let i = 0; i < 4200; i++) {
      const j = r.plan()
      if (j.boat && r.w.stats.letters >= 7) {
        data.farm.elapsed = j.walk / 2
        data.farm.last = data.farm.progressAt = Date.now()
        localStorage.setItem('daybloom.v1', JSON.stringify(data))
        return
      }
      r.complete(j)
    }
    throw new Error('missing crossing')
  })
  await p.reload()
  await expect(p.locator('.activity')).toContainText('Sailing')
  await click(p, 'Pause farm')
  await p.getByTitle('Open valley map').click()
  await expect(p.getByRole('img', { name: 'Starling Valley map' })).toBeVisible()
  await expect(p.locator('.map-caption')).toContainText('Lantern Sound')
  await expect(p.locator('.map-pin')).toHaveCount(11)
  await expect(p.locator('.chart polyline')).toHaveCount(2)
  await click(p, 'Letters')
  await expect(p.locator('.letter')).toHaveCount(7)
  await expect(p.locator('.letter').first()).toContainText('Both shores')
  await expect(p.locator('details.memory')).toHaveCount(8)
  await p.getByText('Three short flashes', { exact: true }).click()
  await expect(p.locator('details[open]')).toContainText('garden')
  await click(p, 'Neighbors')
  await expect(p.locator('.neighbor-row')).toHaveCount(8)
  await click(p, 'Close')
  await click(p, 'Resume farm')
  await expect(p.locator('.activity')).toContainText('Sailing')
})

test('a board completion renews the same weather, and a reload cannot restart it', async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await click(p, 'Board')
  await p
    .locator('[data-status=todo] .task')
    .first()
    .dragTo(p.locator('[data-status=done] .group-header'))
  await expect(p.locator('.garden-weather')).toBeVisible()
  await expect(p.locator('.reward')).toHaveCSS('animation-name', 'none')
  const before = await save(p)
  expect(before.world.stats.tasks).toBe(1)
  expect(before.gardenUntil - before.last).toBe(20 * 60000)
  await p.reload()
  await expect(p.locator('.garden-weather')).toBeVisible()
  await expect(p.locator('.reward')).toHaveCount(0)
  expect((await save(p)).gardenUntil).toBe(before.gardenUntil)
  await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('daybloom.v1')!)
    for (const key of ['last', 'progressAt', 'gardenUntil', 'gardenNext']) d.farm[key] -= 21 * 60000
    localStorage.setItem('daybloom.v1', JSON.stringify(d))
  })
  await p.reload()
  await expect(p.locator('.garden-weather')).toHaveCount(0)
  await expect.poll(async () => (await save(p)).gardenUntil).toBe(0)
  const after = await save(p)
  expect(after.world.stats.gardenHelps).toBeGreaterThan(0)
  expect(after.world.stats.gardenHelps).toBeLessThanOrEqual(4)
  await click(p, 'Farm journal')
  await expect(p.locator('.garden-note')).toContainText('20 minutes')
})
