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
type Context = {
  tasks: Task[]
  conversation: { text: string; created?: { id: string }[]; review?: { status: string } }[]
  pendingReview?: unknown
  request: string
}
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
  const threads = new Map<string, string>()
  let failChat = false
  const settings = () => ({ profile, available: ['obsidian', 'telegram', 'email', 'calendar'] })
  await page.exposeFunction('nativeBridge', async (method: string, args: Record<string, string>) => {
    switch (method) {
      case 'pip_chat_index':
        return Array.from(threads.values(), (raw) => {
          const { id, title, updated } = JSON.parse(raw)
          return { id, title, updated }
        }).sort((a, b) => b.updated - a.updated)
      case 'pip_chat_read':
        return threads.get(args.id)
      case 'pip_chat_save':
        if (failChat) throw Error('Disk full')
        threads.set(args.id, args.raw)
        return
      case 'pip_chat_delete':
        threads.delete(args.id)
        return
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
    threads,
    disk: () => disk,
    failChatSave: (fail: boolean) => {
      failChat = fail
    },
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
  await expect(page.getByText('Response from Pip')).toHaveCount(2)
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

test('conversation, drafts and compact view survive reopening, with isolated threads and deletion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 630 })
  const requests: Context[] = []
  const { ask, prompt, button, threads, disk, titles } = await setup(page, (ctx) => {
    requests.push(ctx)
    return ctx.request === 'Create a second list' ? [create('Keep me')] : []
  })
  const feed = page.getByRole('log', { name: 'Conversation' })
  const reopen = () => page.getByRole('button', { name: /Ask Pip/ }).click()
  await ask('Plan a quiet weekend')
  await expect(feed).toContainText('Response from Pip')
  await prompt.fill('My first draft')
  await prompt.press('Shift+Enter')
  await prompt.pressSequentially('second line')
  await button('Compact view').click()
  await expect(page.getByRole('region', { name: 'Chat history' })).toHaveCount(0)
  await button('Close').click()
  await reopen()
  await expect(button('Open chats')).toBeVisible()
  await expect(prompt).toHaveValue('My first draft\nsecond line')
  await button('Open chats').click()
  await button('New chat').click()
  await expect(prompt).toHaveValue('')
  await ask('Create a second list')
  await expect(feed).toContainText('Keep me')
  expect(requests[1].conversation).toEqual([])
  await button('Plan a quiet weekend').click()
  await expect(prompt).toHaveValue('My first draft\nsecond line')
  await ask('What about Saturday?')
  await expect(feed.getByText('Response from Pip')).toHaveCount(2)
  expect(requests[2].conversation.map((m) => m.text)).toEqual([
    'Plan a quiet weekend',
    'Response from Pip',
  ])
  expect(disk()).not.toContain('quiet weekend')
  await expect.poll(() => threads.size).toBe(2)
  await page.reload()
  await reopen()
  await expect(feed).toContainText('What about Saturday?')
  await button('Create a second list').click()
  await expect(feed).toContainText('Keep me')
  await button('Delete chat Create a second list').click()
  await button('Cancel').click()
  await expect(feed).toContainText('Keep me')
  await button('Delete chat Create a second list').click()
  await button('Delete').click()
  await expect.poll(() => threads.size).toBe(1)
  await expect(feed).not.toContainText('Keep me')
  await expect(button('Plan a quiet weekend')).toBeVisible()
  expect(titles()).toContain('Keep me')
})

test('questions keep proposals open, revisions replace them and applying remains in the same thread', async ({
  page,
}) => {
  const requests: Context[] = []
  const { ask, button, titles, prompt, threads } = await setup(page, (ctx) => {
    requests.push(ctx)
    if (!ctx.request.startsWith('Rename')) return []
    return [{ ...create(ctx.request.slice(7)), kind: 'update', id: ctx.tasks[0].id }]
  })
  await ask('Rename Basil')
  await expect(button('Apply 1 change')).toBeVisible()
  await ask('Why this title?')
  await expect(page.getByRole('log').getByText('Response from Pip')).toHaveCount(2)
  expect(requests[1].pendingReview).toBeTruthy()
  await expect(button('Apply 1 change')).toBeVisible()
  await ask('Rename Lavender')
  await expect(page.getByText(/Replaced by a later suggestion/)).toBeVisible()
  await expect
    .poll(() => JSON.parse([...threads.values()][0]).pending.changes[0].task.title)
    .toBe('Lavender')
  await page.reload()
  await page.getByRole('button', { name: /Ask Pip/ }).click()
  await button('Apply 1 change').click()
  await expect.poll(titles).toEqual(['Lavender'])
  await expect(page.getByText(/Applied · 1 change/)).toBeVisible()
  await expect(prompt).toBeFocused()
  await ask('How does that look?')
  await expect.poll(() => requests.length).toBe(4)
  expect(requests[3].pendingReview).toBeUndefined()
  expect(requests[3].conversation.at(-1)?.review?.status).toBe('applied')
  expect(requests[3].tasks[0].title).toBe('Lavender')
})

test('a saved review cannot overwrite a later manual task edit', async ({ page }) => {
  const { ask, button, titles } = await setup(page, (ctx) => [
    { ...create('Old suggestion'), kind: 'update', id: ctx.tasks[0].id },
  ])
  await ask('Rename the task')
  await expect(button('Apply 1 change')).toBeVisible()
  await button('Close').click()
  await button('Original').click()
  await page.getByRole('dialog').getByRole('textbox').first().fill('New decision')
  await button('Save changes').click()
  await page.getByRole('button', { name: /Ask Pip/ }).click()
  await expect(button('Apply 1 change')).toBeDisabled()
  await expect(page.getByText(/These items changed/)).toBeVisible()
  await button('Discard').click()
  await expect(button('Apply 1 change')).toHaveCount(0)
  expect(titles()).toEqual(['New decision'])
})

test('failed chat writes can be retried without sending the same request twice', async ({ page }) => {
  const { ask, button, titles, failChatSave, threads, profiles } = await setup(page, () => [
    create('Save once'),
  ])
  failChatSave(true)
  await ask('Add one')
  await expect(page.getByRole('alert')).toContainText('Chat not saved')
  await expect.poll(titles).toEqual(['Original', 'Save once'])
  failChatSave(false)
  await button('Retry save').click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect.poll(() => threads.size).toBe(1)
  expect(profiles).toHaveLength(1)
})

test('filtering draft titles opens the right chat and erasing a draft leaves no blank threads', async ({
  page,
}) => {
  const { button, prompt, threads, profiles } = await setup(page, () => [])
  for (const title of ['Laundry', 'Seedlings', 'Walk', 'Gifts', 'Weekend']) {
    await prompt.fill(title)
    await button('New chat').click()
    await expect(prompt).toHaveValue('')
  }
  await page.getByRole('searchbox', { name: 'Filter chats' }).fill('seed')
  await expect(button('Laundry')).toHaveCount(0)
  await button('Seedlings').click()
  await expect(prompt).toHaveValue('Seedlings')
  await prompt.clear()
  await button('Close').click()
  await expect.poll(() => threads.size).toBe(4)
  await page.getByRole('button', { name: /Ask Pip/ }).click()
  await expect(button('Laundry')).toBeVisible()
  await expect(button('Seedlings')).toHaveCount(0)
  expect(profiles).toHaveLength(0)
})
