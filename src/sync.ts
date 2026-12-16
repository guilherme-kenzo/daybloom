import { z } from 'zod'
import { equal, merge, samePlanner, shared, type Shared } from './merge'
import { schema } from './storage'
import type { Data } from './model'

const shape = schema
  .pick({ version: true, tasks: true, projects: true, goals: true, sampleGoal: true, farm: true })
  .extend({ farm: schema.shape.farm.extend({ world: schema.shape.farm.shape.world.unwrap() }) })
  .strict()
  .refine((d) =>
    [d.projects, d.tasks].every(
      (items) => items.every((t) => t.id) && new Set(items.map((t) => t.id)).size === items.length,
    ),
  )
const revision = z.object({ id: z.uuid(), doc: shape })
const saved = z.object({
  server: z.uuid(),
  base: revision.nullable(),
  pending: revision.optional(),
  conflictAt: z.number().optional(),
})
export type Checkpoint = z.infer<typeof saved>
const response = z.object({
  server: z.uuid(),
  head: z.uuid().nullable(),
  accepted: z.boolean(),
  doc: shape.optional(),
})
export type Channel = {
  server: string
  request: (action: 'read' | 'write', body: object) => Promise<unknown>
  current: () => { data: Data; checkpoint?: unknown; blocked?: boolean }
  // The implementation must atomically save the document and checkpoint
  // together before the promise resolves. No credential is part of either.
  commit: (
    checkpoint: Checkpoint,
    change?: { doc: Shared; backup: boolean; conflict: boolean },
  ) => Promise<void>
}
function checked<T extends z.ZodType>(type: T, input: unknown): z.infer<T> {
  const result = type.safeParse(input)
  // Refuse future fields that the current version would silently strip.
  if (!result.success || !equal(result.data, input))
    throw new Error('Unrecognized sync data. Check the app versions and recovery copies.')
  return result.data
}

function needsUpload(local: Shared, remote: Shared, manual: boolean) {
  if (!samePlanner(local, remote)) return true
  const a = local.farm,
    b = remote.farm
  return (
    a.paused !== b.paused ||
    !equal(a.village, b.village) ||
    !equal(a.upgrades, b.upgrades) ||
    a.started !== b.started ||
    (!a.paused && (manual || Math.abs(a.last - b.last) >= 300000) && !equal(a, b))
  )
}

export async function synchronize(channel: Channel, manual = false) {
  const { server, request, commit, current } = channel
  for (let attempt = 0; attempt < 6; attempt++) {
    if (current().blocked) return false
    const raw = current().checkpoint
    const savedState = raw === undefined ? undefined : checked(saved, raw)
    const previous = savedState?.server === server ? savedState : undefined
    const base = previous?.base ?? null
    const pending = previous?.pending
    const message = checked(
      response,
      await request('read', { server, base: base?.id, pending: pending?.id }),
    )
    const { head, doc, accepted } = message
    const unchanged = head === (base?.id ?? null)
    if (
      message.server !== server ||
      !!doc === unchanged ||
      (!head && base) ||
      (accepted && (!pending || unchanged)) ||
      (head === pending?.id && (!accepted || !equal(doc, pending.doc)))
    ) {
      throw new Error('Inconsistent server history. Sync stopped to protect your data.')
    }
    // Sample the latest local edits AFTER network I/O. Block incoming changes
    // while a draft, assistant proposal or undo action is open.
    const state = current()
    if (state.blocked || raw !== state.checkpoint) return false
    const local = checked(shape, shared(state.data))
    let next: Checkpoint = {
      server,
      base: head && doc ? { id: head, doc } : base,
      conflictAt: previous?.conflictAt,
    }
    let change: Parameters<Channel['commit']>[1]
    if (unchanged && pending) {
      // A timed-out write may still be in flight. Reuse the exact same ID
      // and snapshot before publishing any more recent local changes.
      next.pending = pending
    } else {
      const ancestor = accepted ? pending : base
      const remote = next.base?.doc
      const incoming = remote && head !== ancestor?.id
      const result = incoming ? merge(ancestor?.doc, local, remote) : { doc: local, conflict: false }
      const merged = checked(shape, result.doc)
      if (incoming && (!equal(local, merged) || result.conflict)) {
        const backup =
          !ancestor ||
          result.conflict ||
          !samePlanner(local, merged) ||
          !equal(local.farm.upgrades, merged.farm.upgrades) ||
          local.farm.paused !== merged.farm.paused
        change = { doc: merged, backup, conflict: result.conflict }
        if (result.conflict) next.conflictAt = Date.now()
      }
      if (!remote || needsUpload(merged, remote, manual))
        next.pending = { id: crypto.randomUUID(), doc: merged }
    }
    // Never strand an unsendable snapshot in the outbox. After trimming
    // a large workspace the next attempt must be able to send the new one.
    if (
      next.pending &&
      new TextEncoder().encode(JSON.stringify(next.pending.doc)).length > 8 * 1024 * 1024
    )
      throw new Error('Workspace exceeds the 8 MiB sync limit. Export a backup before reducing it.')
    if (change || next.pending || !equal(next, previous)) await commit(next, change)
    if (!next.pending) return true
    const version = next.pending
    try {
      const result = await request('write', { server, parent: head, ...version })
      if (!equal(result, { head: version.id }))
        throw new Error('Unconfirmed sync write. Will verify on the next connection.')
    } catch (e) {
      if (e === 'stale') continue
      throw e
    }
    next = { server, base: version, conflictAt: next.conflictAt }
    await commit(next)
    // A local edit or delete during the request is still dirty. Never
    // install the acknowledged snapshot over the newer workspace.
    if (!needsUpload(current().data, version.doc, false)) return true
  }
  throw new Error('The workspace is busy. Daybloom will retry shortly.')
}
