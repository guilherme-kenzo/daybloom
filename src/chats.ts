import { z } from 'zod'
import { describe, type preparePlan } from './agent'
import { schema } from './storage'
import { labelDate, shortTime, type Change, type Data } from './model'

const task = schema.shape.tasks.element
const change = z.discriminatedUnion('type', [
  z.object({ type: z.literal('save'), task }),
  z.object({ type: z.literal('delete'), id: z.string() }),
  z.object({ type: z.literal('goal'), date: z.iso.date(), text: z.string() }),
])
const message = z.object({
  from: z.enum(['you', 'pip']),
  text: z.string(),
  at: z.number().int().min(0).max(8640000000000000),
  created: z.array(z.object({ id: z.string(), title: z.string(), schedule: z.string() })).optional(),
  review: z
    .object({
      status: z.enum(['pending', 'applied', 'discarded', 'replaced']),
      items: z.array(z.array(z.string()).length(3)).min(1),
    })
    .optional(),
})
const chatSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  updated: z.number(),
  messages: z.array(message),
  draft: z.string(),
  pending: z.object({ changes: z.array(change).min(1).max(150), base: z.string() }).optional(),
})

export type Chat = z.infer<typeof chatSchema>
export type Message = z.infer<typeof message>
export type Summary = Pick<Chat, 'id' | 'title' | 'updated'>

export function newChat(): Chat {
  return { id: crypto.randomUUID(), title: 'New chat', updated: Date.now(), messages: [], draft: '' }
}

export function parseChat(raw: string, id: string): Chat {
  const decoded = chatSchema.safeParse(JSON.parse(raw))
  if (!decoded.success || decoded.data.id !== id) throw Error('Invalid chat file.')
  const { messages, pending } = decoded.data
  if (messages.length % 2 || messages.some((m, i) => m.from !== (i % 2 ? 'pip' : 'you')))
    throw Error('Invalid conversation.')
  const reviews = messages.filter((m) => m.review?.status === 'pending')
  if (
    reviews.length !== Number(!!pending) ||
    reviews[0]?.review?.items.length !== pending?.changes.length
  )
    throw Error('Invalid pending review.')
  return decoded.data
}

export function draft(chat: Chat, text: string): Chat {
  const title = chat.messages[0]?.text || text
  return {
    ...chat,
    draft: text,
    updated: Date.now(),
    title: Array.from(title.trim().replace(/\s+/g, ' ')).slice(0, 100).join('') || 'Untitled chat',
  }
}

// Bind each proposal to only the tasks, projects and goals it will change.
// Other tasks, farm ticks and unrelated sync updates can continue normally.
function baseline(changes: Change[], data: Data) {
  const rows = changes.map((c) => {
    if (c.type === 'goal') return [c.date, data.goals[c.date] ?? '']
    const old = data.tasks.find((t) => t.id === (c.type === 'save' ? c.task.id : c.id))
    if (!old) return null
    const ids = [old.project, c.type === 'save' ? c.task.project : ''].filter(Boolean)
    const projects = ids.map((id) => data.projects.find((p) => p.id === id)?.name)
    if (projects.includes(undefined)) return null
    return [task.parse(old), projects]
  })
  return rows.includes(null) ? null : JSON.stringify(rows)
}

export function reviewCurrent(chat: Chat, data: Data) {
  if (!chat.pending || baseline(chat.pending.changes, data) !== chat.pending.base) return false
  const displayed = chat.messages.find((m) => m.review?.status === 'pending')?.review?.items
  return JSON.stringify(displayed) === JSON.stringify(chat.pending.changes.map((c) => describe(c, data)))
}

export function resolveReview(chat: Chat, status: 'applied' | 'discarded' | 'replaced'): Chat {
  return {
    ...chat,
    updated: Date.now(),
    pending: undefined,
    messages: chat.messages.map((m) =>
      m.review?.status === 'pending' ? { ...m, review: { ...m.review, status } } : m,
    ),
  }
}

export function completeTurn(
  chat: Chat,
  user: Message,
  plan: ReturnType<typeof preparePlan>,
  data: Data,
): Chat {
  const reply: Message = { from: 'pip', text: plan.message, at: Date.now() }
  if (plan.creates.length) {
    reply.created = plan.creates.map(({ task }) => ({
      id: task.id,
      title: task.title,
      schedule: [
        task.date ? labelDate(task.date) : 'No date',
        task.time && shortTime(task.time),
        data.projects.find((p) => p.id === task.project)?.name,
      ]
        .filter(Boolean)
        .join(' · '),
    }))
  }
  let next = chat
  if (plan.review.length) {
    const base = baseline(plan.review, data)
    if (!base) throw Error('A task changed. Ask Pip to try again.')
    reply.review = { status: 'pending', items: plan.review.map((c) => describe(c, data)) }
    next = { ...resolveReview(chat, 'replaced'), pending: { changes: plan.review, base } }
  }
  return { ...next, draft: '', updated: reply.at, messages: [...next.messages, user, reply] }
}

// A bounded window of completed turns. Never include drafts, other threads,
// saved rollback data, or the currently submitted request a second time.
export function recent(chat: Chat) {
  let start = chat.messages.length
  let left = 32000
  while (start >= 2 && chat.messages.length - start < 24) {
    const pair = chat.messages.slice(start - 2, start)
    left -= JSON.stringify(pair).length
    if (left < 0 && start !== chat.messages.length) break
    start -= 2
  }
  return chat.messages.slice(start)
}
