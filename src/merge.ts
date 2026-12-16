import { note, upgrades, type Farm } from './farm'
import { clearSamples, starter, statuses, type Data, type Project, type Task } from './model'

export type Shared = Pick<Data, 'version' | 'tasks' | 'projects' | 'goals' | 'sampleGoal' | 'farm'>
export function shared({ version, tasks, projects, goals, sampleGoal, farm }: Shared): Shared {
  return { version, tasks, projects, goals, sampleGoal, farm }
}

// Object key order differs across Rust, JS and older saves. Array order matters.
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false
  const x = a as Record<string, unknown>,
    y = b as Record<string, unknown>
  return (
    Object.keys(x).every((k) => equal(x[k], y[k])) &&
    Object.keys(y).every((k) => y[k] === undefined || Object.hasOwn(x, k))
  )
}

export function samePlanner(a: Shared, b: Shared) {
  return (
    equal(a.tasks, b.tasks) &&
    equal(a.projects, b.projects) &&
    equal(a.goals, b.goals) &&
    a.sampleGoal === b.sampleGoal
  )
}

type Item = { id: string }
function index<T extends Item>(items: T[]) {
  return new Map(items.map((v) => [v.id, v]))
}

// Preserve a single-sided reorder. If both reordered the same list the
// committed order wins, with additions inserted near their original neighbors.
function ordered<T extends Item>(base: T[], local: T[], remote: T[], kept: Map<string, T>) {
  const b = index(base),
    l = index(local),
    r = index(remote)
  const common = (items: T[]) =>
    items.filter((v) => b.has(v.id) && l.has(v.id) && r.has(v.id)).map((v) => v.id)
  const old = common(base)
  const localOrder = !equal(old, common(local)) && equal(old, common(remote))
  const [first, second] = localOrder ? [local, remote] : [remote, local]
  const ids = new Set(first.map((v) => v.id))
  const before = new Map<string, T[]>()
  let extra: T[] = []
  for (const { id } of second) {
    const value = kept.get(id)
    if (!value) continue
    if (!ids.has(id)) extra.push(value)
    else if (extra.length) {
      before.set(id, extra)
      extra = []
    }
  }
  const result: T[] = []
  for (const { id } of first) {
    for (const next of before.get(id) ?? []) result.push(next)
    const value = kept.get(id)
    if (value) result.push(value)
  }
  return result.concat(extra)
}

function mergeFarm(base: Farm | undefined, local: Farm, remote: Farm, conflict: () => void) {
  if (!base || local.started !== remote.started) {
    // A second installation can have a completely unrelated save. Never
    // splice its inventory or timers into an established world.
    if (local.turn > 0 && remote.turn > 0 && local.started !== remote.started) conflict()
    return local.turn > remote.turn ? local : remote
  }
  if (equal(local, base)) return remote
  if (equal(remote, base)) return local
  // A sleeping client may have simulated many classic jobs on startup.
  // Once another device enrolled this farm, that speculative catch-up
  // must not replace the shared story. Retain a recovery copy instead.
  const joining = remote.village?.enabled && !local.village && !base.village
  if (joining) {
    if (local.turn > base.turn || !equal(local.upgrades, base.upgrades)) conflict()
  }
  if (!joining && local.paused !== remote.paused) {
    // Respect an explicit pause even when the other machine kept ticking.
    const chosen = local.paused !== base.paused ? local : remote
    if (!equal(local.upgrades, remote.upgrades)) conflict()
    return chosen
  }
  const preferLocal = joining
    ? false
    : local.turn !== remote.turn
      ? local.turn > remote.turn
      : local.village?.changed !== remote.village?.changed
        ? (local.village?.changed ?? 0) > (remote.village?.changed ?? 0)
        : !!local.village?.plan !== !!remote.village?.plan
          ? !!local.village?.plan
          : local.elapsed !== remote.elapsed
            ? local.elapsed > remote.elapsed
            : local.last > remote.last
  const [ahead, other] = preferLocal ? [local, remote] : [remote, local]
  const farm = structuredClone(ahead)
  if (joining && local.paused !== base.paused) farm.paused = local.paused
  if ((other.village?.changed ?? 0) > (farm.village?.changed ?? 0) && other.village) {
    farm.village = {
      enabled: other.village.enabled,
      changed: other.village.changed,
      life: farm.village?.life ?? other.village.life,
      receipt: farm.village?.receipt,
    }
    farm.elapsed = 0
  }
  // Share effects without replaying either device's harvests or spending
  // the same balance twice. Garden timers are absolute, never cumulative.
  if (other.gardenUntil > farm.gardenUntil && other.gardenUntil > farm.last) {
    farm.gardenUntil = other.gardenUntil
    farm.gardenNext = Math.max(farm.gardenNext, other.gardenNext)
  }
  farm.progressAt = Math.min(farm.last, Math.max(farm.progressAt, other.progressAt))
  if ((other.world.stats.tasks ?? 0) > (farm.world.stats.tasks ?? 0))
    farm.world.stats.tasks = other.world.stats.tasks
  for (const id of other.upgrades) {
    if (farm.upgrades.includes(id)) continue
    const item = upgrades.find((u) => u.id === id)
    if (!item || item.price > farm.coins) {
      conflict()
      continue
    }
    farm.coins -= item.price
    farm.upgrades.push(id)
    note(farm, 'Welcomed ' + item.name.toLowerCase() + ' to the farm.')
  }
  return farm
}

export function merge(base: Shared | undefined, input: Shared, remote: Shared) {
  let conflict = false
  const flag = () => {
    conflict = true
  }
  // Untouched examples use fresh random IDs on each install. The existing
  // workspace owns its examples and default folders. Keep real local edits.
  let local = input
  const initial = base ? undefined : starter()
  const defaults = index(initial?.projects ?? [])
  if (initial) {
    const clean = clearSamples({ ...initial, ...input })
    const projects = clean.projects.filter(
      (p) => !equal(defaults.get(p.id), p) || clean.tasks.some((t) => t.project === p.id),
    )
    local = shared({ ...clean, projects, sampleGoal: undefined })
  }
  function choose<T>(old: T | undefined, l: T, r: T, fallback?: () => T) {
    if (equal(l, r) || equal(old, r)) return l
    if (equal(old, l)) return r
    flag()
    return fallback ? fallback() : r
  }
  function text(old: string | undefined, l: string, r: string) {
    return choose(old, l, r, () => {
      if (!l || !r) return l || r
      if (old && l.startsWith(old) && r.startsWith(old))
        return r + '\n' + l.slice(old.length).trimStart()
      return r + '\n\n' + l
    })
  }
  function items<T extends Item>(
    old: T[],
    left: T[],
    right: T[],
    combine: (o: T | undefined, l: T, r: T) => T,
  ) {
    const b = index(old),
      l = index(left),
      r = index(right)
    const keep = new Map<string, T>()
    for (const id of new Set([...l.keys(), ...r.keys()])) {
      const prev = b.get(id),
        a = l.get(id),
        c = r.get(id)
      if (a && c) {
        keep.set(id, equal(a, c) || equal(c, prev) ? a : equal(a, prev) ? c : combine(prev, a, c))
      } else {
        const survivor = (a ?? c)!
        if (equal(prev, survivor)) continue
        if (prev) flag() // A concurrent edit survives deletion.
        keep.set(id, survivor)
      }
    }
    return ordered(old, left, right, keep)
  }
  const projects = items<Project>(base?.projects ?? [], local.projects, remote.projects, (o, l, r) => ({
    id: r.id,
    name: choose((o ?? defaults.get(l.id))?.name, l.name, r.name),
    color: choose((o ?? defaults.get(l.id))?.color, l.color, r.color),
  }))
  const folders = index(projects)
  const tasks = items<Task>(base?.tasks ?? [], local.tasks, remote.tasks, (o, l, r) => {
    const status = choose(o?.status, l.status, r.status, () =>
      statuses.indexOf(l.status) > statuses.indexOf(r.status) ? l.status : r.status,
    )
    let notes = text(o?.notes, l.notes, r.notes)
    const title = choose(o?.title, l.title, r.title, () => {
      notes = [notes, 'Alternate title · ' + l.title].filter(Boolean).join('\n\n')
      return r.title
    })
    const schedule = (t: Task) => ({ date: t.date, time: t.time })
    return {
      id: l.id,
      title,
      notes,
      status,
      ...choose(o && schedule(o), schedule(l), schedule(r)),
      priority: choose(o?.priority, l.priority, r.priority),
      project: choose(o?.project, l.project, r.project),
      started: !!(l.started || r.started),
      completed: !!(l.completed || r.completed),
      finishedAt: status === 'done' ? (r.finishedAt ?? l.finishedAt) : undefined,
      sample: !!(l.sample && r.sample),
    }
  }).map((t) => (t.project && !folders.has(t.project) ? { ...t, project: '' } : t))
  const goals: Record<string, string> = {}
  let sampleGoal: string | undefined
  for (const date of new Set([...Object.keys(local.goals), ...Object.keys(remote.goals)])) {
    const o = base?.goals[date],
      l = local.goals[date],
      r = remote.goals[date]
    if (!base && remote.sampleGoal === date && l !== undefined) {
      goals[date] = l
      continue
    }
    if (l === undefined || r === undefined) {
      const value = l ?? r
      if (value === o) continue
      if (o !== undefined) flag()
      goals[date] = value
    } else goals[date] = text(o, l, r)
    if (remote.sampleGoal === date && (!base || local.sampleGoal === date)) sampleGoal = date
  }
  const farm = mergeFarm(base?.farm, local.farm, remote.farm, flag)
  return { doc: { version: 1 as const, tasks, projects, goals, sampleGoal, farm }, conflict }
}
