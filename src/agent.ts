import { z } from 'zod'
import { fresh, priorities, statuses, statusNames, type Change, type Data } from './model'
import { isoDay, clock } from './storage'
const planSchema = z.object({
  message: z.string(),
  actions: z
    .array(
      z.object({
        kind: z.enum(['create', 'update', 'delete', 'goal']),
        id: z.string().nullable(),
        title: z.string().max(300).nullable(),
        notes: z.string().max(20000).nullable(),
        status: z.enum(statuses).nullable(),
        priority: z.number().int().min(0).max(3).nullable(),
        project: z.string().nullable(),
        date: isoDay.nullable(),
        time: clock.nullable(),
      }),
    )
    .max(150),
})
export function preparePlan(raw: string, data: Data, today: string) {
  const plan = planSchema.safeParse(JSON.parse(raw))
  if (!plan.success) throw new Error('Codex proposed an invalid change. Try rephrasing the request.')
  const seen = new Set<string>()
  const changes = plan.data.actions.map((a): Change => {
    if (a.kind === 'goal') return { type: 'goal', date: a.date || today, text: a.title ?? '' }
    const existing = data.tasks.find((t) => t.id === a.id)
    if (a.kind !== 'create') {
      if (!existing || seen.has(existing.id))
        throw new Error('A task reference was unclear. Ask Codex to use the exact task title.')
      seen.add(existing.id)
      if (a.kind === 'delete') return { type: 'delete', id: existing.id }
    }
    const task = a.kind === 'create' ? fresh(today) : { ...existing! }
    for (const k of ['title', 'notes', 'time', 'date'] as const) if (a[k] !== null) task[k] = a[k]
    if (!task.title.trim()) throw new Error('A task needs a title.')
    if (a.priority !== null) task.priority = a.priority
    if (a.status !== null) task.status = a.status
    if (a.project !== null) {
      const match = data.projects.find(
        (p) => p.name.toLowerCase() === a.project!.toLowerCase() || p.id === a.project,
      )
      if (!match && a.project)
        throw new Error('Unknown project “' + a.project + '”. Add it before continuing.')
      task.project = match?.id || ''
    }
    if (!task.date) task.time = ''
    return { type: 'save', task }
  })
  return { message: plan.data.message, changes }
}
export function describe(c: Change, d: Data) {
  if (c.type === 'goal') return ['Goal · ' + c.date, c.text || 'Clear daily goal', '']
  if (c.type === 'delete') return ['Delete', d.tasks.find((t) => t.id === c.id)!.title, '']
  const t = c.task,
    old = d.tasks.find((o) => o.id === t.id)
  const details = [
    (!old || old.status !== t.status) && statusNames[t.status],
    (!old || old.date !== t.date || old.time !== t.time) &&
      [t.date || 'No date', t.time].filter(Boolean).join(' '),
    (!old || old.project !== t.project) &&
      (d.projects.find((p) => p.id === t.project)?.name || 'No project'),
    (!old || old.priority !== t.priority) &&
      (t.priority ? priorities[t.priority] + ' priority' : 'No priority'),
    (old?.notes ?? '') !== t.notes && (t.notes || 'Clear notes'),
  ]
    .filter(Boolean)
    .join(' · ')
  return [
    old ? 'Update' : 'Create',
    old && old.title !== t.title ? old.title + ' → ' + t.title : t.title,
    details,
  ]
}
