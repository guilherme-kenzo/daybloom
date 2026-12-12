import { test, expect, type Page } from '@playwright/test'
import { clearSamples, starter, fresh, day, type Task } from '../src/model'
import { service } from './sync/server'

const create = (title: string) => ({
  kind: 'create',
  id: null,
  title,
  notes: null,
  status: null,
  priority: null,
  project: null,
  date: null,
  time: null,
})
type Context = { tasks: Task[]; conversation: { created?: { id: string }[] }[] }
const defaultProfile = {
  enabled: true,
  obsidian: true,
  telegram: true,
  email: true,
  calendar: true,
  shell: false,
}
async function setup(
  page: Page,
  answer: (context: Context) => object[] | Promise<object[]>,
  server?: Awaited<ReturnType<typeof service>>,
) {
  const initial = clearSamples(starter())
  initial.tasks.push({ ...fresh(day()), title: 'Original' })
  let disk = JSON.stringify(initial)
  let profile = { ...defaultProfile }
  let failWrite = false
  const profiles: (typeof profile)[] = []
  const settings = () => ({ profile, available: ['obsidian', 'telegram', 'email', 'calendar'] })
  await page.exposeFunction('nativeBridge', async (method: string, args: Record<string, string>) => {
    switch (method) {
      case 'pip_profile':
        return settings()
      case 'save_pip_profile':
        if (failWrite) throw Error('Disk full')
        profile = args.profile as unknown as typeof profile
        return settings()
      case 'load':
        return disk
      case 'save':
        disk = args.data
        return
      case 'sync_settings':
        return server ? { url: server.url, server: server.server } : null
      case 'sync_request':
        return server!.request(args.action, args.body as unknown as object)
      case 'ask_agent':
        profiles.push(args.profile as unknown as typeof profile)
        return JSON.stringify({
          message: 'Response from Pip',
          actions: await answer(JSON.parse(args.context)),
        })
      case 'cancel_agent':
        return
      default:
        throw new Error(method)
    }
  })
  await page.addInitScript(() =>
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: { invoke: (window as unknown as { nativeBridge: unknown }).nativeBridge },
    }),
  )
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.getByRole('button', { name: /Ask Pip/ }).click()
  const prompt = page.getByPlaceholder('Ask Pip anything about your tasks…')
  const ask = async (request: string) => {
    await prompt.fill(request)
    await prompt.press('Enter')
  }
  const tasks = () => JSON.parse(disk).tasks as Task[]
  return {
    ask,
    prompt,
    button,
    tasks,
    titles: () => tasks().map((task) => task.title),
    profiles,
    failSave: () => {
      failWrite = true
    },
  }
}

test('Pip remembers each integration and the independent shell switch across chats, Settings and reloads', async ({
  page,
}) => {
  const { button, ask, prompt, profiles } = await setup(page, () => [])
  const checkbox = (name: string) => page.getByRole('checkbox', { name, exact: true })
  await expect(button('MCP on · 4')).toHaveAttribute('aria-pressed', 'true')
  await ask('First request')
  await expect(page.getByText('Response from Pip')).toBeVisible()
  expect(profiles).toEqual([defaultProfile])
  await prompt.fill('Remember my draft')
  await button('Customize Pip profile').click()
  await expect(checkbox('Google Calendar')).toBeChecked()
  await expect(checkbox('Read-only shell')).not.toBeChecked()
  await checkbox('Email').uncheck()
  await checkbox('Telegram').uncheck()
  await expect(button('MCP on · 2')).toBeVisible()
  await button('Customize Pip profile').click()
  await expect(prompt).toHaveValue('Remember my draft')
  await button('MCP on · 2').click()
  await expect(button('MCP off')).toBeVisible()
  await page.reload()
  await button('Settings').click()
  const region = page.getByRole('region', { name: 'Pip integrations' })
  await region.getByRole('button', { name: 'Customize' }).click()
  await expect(checkbox('Obsidian')).toBeDisabled()
  await expect(checkbox('MCP integrations')).not.toBeChecked()
  await checkbox('MCP integrations').check()
  await checkbox('Read-only shell').check()
  await expect(checkbox('Telegram')).not.toBeChecked()
  await expect(checkbox('Email')).not.toBeChecked()
  await button('Close').click()
  await page.getByRole('button', { name: /Ask Pip/ }).click()
  await expect(button('MCP on · 2')).toBeVisible()
  await expect(page.getByText('Shell on')).toBeVisible()
  await ask('Second request')
  await expect(page.getByText('Response from Pip')).toBeVisible()
  expect(profiles[1]).toEqual({ ...defaultProfile, telegram: false, email: false, shell: true })
})

test('a failed profile write blocks requests until settings are reloaded', async ({ page }) => {
  const { ask, button, failSave, profiles } = await setup(page, () => [])
  failSave()
  await button('MCP on · 4').click()
  await expect(page.getByRole('alert')).toContainText('Disk full')
  await ask('no tools please')
  await expect(button('Send')).toBeDisabled()
  expect(profiles).toHaveLength(0)
  await button('Reload profile').click()
  await expect(button('Send')).toBeEnabled()
  await expect(button('MCP on · 4')).toBeVisible()
})

test('Pip creates multiple tasks immediately and can correct the new task in the same chat', async ({
  page,
}) => {
  const requests: Context[] = []
  const { ask, prompt, button, tasks, titles } = await setup(page, (ctx) => {
    requests.push(ctx)
    return requests.length === 1
      ? [{ ...create('Dentist'), project: 'Personal', time: '15:00', priority: 3 }, create('Walk')]
      : [{ ...create('Afternoon walk'), kind: 'update', id: ctx.tasks.at(-1)!.id }]
  })
  await ask('Add Dentist at 3 PM and Walk')
  const receipt = page.getByRole('dialog').getByRole('status')
  await expect(receipt).toContainText('Created 2 tasks')
  await expect(receipt).toContainText('3:00 PM · Personal')
  await expect(page.getByRole('button', { name: /^Apply/ })).toHaveCount(0)
  await expect(button('Discard')).toHaveCount(0)
  await expect(prompt).toBeFocused()
  await expect.poll(titles).toEqual(['Original', 'Dentist', 'Walk'])
  const walk = tasks()[2].id
  expect(tasks()[1]).toMatchObject({ time: '15:00', priority: 3, project: 'Personal', sample: false })
  await ask('Rename the last one to Afternoon walk')
  await expect(button('Apply 1 change')).toBeVisible()
  expect(requests[1].tasks[2].id).toBe(walk)
  expect(requests[1].conversation.at(-1)?.created?.at(-1)?.id).toBe(walk)
  expect(titles()[2]).toBe('Walk')
  await button('Apply 1 change').click()
  await expect.poll(titles).toEqual(['Original', 'Dentist', 'Afternoon walk'])
  expect(tasks()[2].id).toBe(walk)
  await page.reload()
  await expect(button('Afternoon walk')).toBeVisible()
})

test('only existing changes need review in a mixed request and discarding keeps the new task', async ({
  page,
}) => {
  const { ask, button, titles } = await setup(page, ({ tasks }) => [
    { ...create(''), kind: 'delete', id: tasks[0].id },
    create('Water basil'),
    { ...create('Finish early'), kind: 'goal' },
  ])
  await ask('Add Water basil, remove Original, and set my goal')
  await expect(button('Apply 2 changes')).toBeVisible()
  await expect.poll(titles).toEqual(['Original', 'Water basil'])
  await button('Discard').click()
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(button('Water basil')).toBeVisible()
  await expect(button('Original')).toBeVisible()
  await expect(page.getByText('Finish early')).toHaveCount(0)
})

test('a bad reference cannot partially commit a creation, and a plain reply changes nothing', async ({
  page,
}) => {
  let first = true
  const { ask, titles } = await setup(page, () => {
    if (!first) return []
    first = false
    return [create('Never added'), { ...create('Bad edit'), kind: 'update', id: 'missing' }]
  })
  await ask('A request with a bad reference')
  await expect(page.getByRole('alert')).toContainText('reference')
  await ask('What is due?')
  await expect(page.getByText('Response from Pip')).toBeVisible()
  expect(titles()).toEqual(['Original'])
})

test('late creation responses after Stop or Close do not change the planner', async ({ page }) => {
  let finish!: (actions: object[]) => void
  let calls = 0
  const { ask, button, titles } = await setup(
    page,
    () =>
      new Promise<object[]>((resolve) => {
        calls++
        finish = resolve
      }),
  )
  await ask('Stop me')
  await expect.poll(() => calls).toBe(1)
  await button('Stop').click()
  finish([create('Stopped')])
  await expect(page.getByRole('alert')).toContainText('stopped')
  await ask('Close me')
  await expect.poll(() => calls).toBe(2)
  await button('Close').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  finish([create('Closed')])
  await page.getByRole('button', { name: /Ask Pip/ }).click()
  await ask('Check')
  await expect.poll(() => calls).toBe(3)
  finish([])
  await expect(page.getByText('Response from Pip')).toBeVisible()
  expect(titles()).toEqual(['Original'])
})

test('auto-created tasks sync while the conversation stays open', async ({ page }) => {
  const s = await service()
  try {
    const { ask, prompt } = await setup(page, () => [create('Sync this')], s)
    await ask('Add Sync this')
    await expect
      .poll(async () => (await s.request('read', {})).doc?.tasks.map((t: Task) => t.title), {
        timeout: 13500,
      })
      .toEqual(['Original', 'Sync this'])
    await expect(prompt).toBeVisible()
  } finally {
    await s.close()
  }
})
