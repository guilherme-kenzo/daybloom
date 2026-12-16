import { newWorld, worldSchema } from './game/state'
import { Routine } from './game/autoplay'
import { villageSchema } from './game/village'
import { android, invoke, isTauri } from './bridge'
import { z } from 'zod'
import { defaultStation, presets, streamUrl } from './stations'
import { starter, statuses, type Data } from './model'
export const desktop = android || isTauri()
const key = 'daybloom.v1'
const whole = z.number().int().nonnegative()
export const isoDay = z.iso.date().or(z.literal(''))
export const clock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .or(z.literal(''))
export const schema = z.object({
  version: z.literal(1),
  scene: z.enum(['auto', 'day', 'sunset']),
  motion: z.boolean(),
  board: z.boolean(),
  station: whole,
  customStations: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        url: z.string().refine((value) => !!streamUrl(value)),
      }),
    )
    .default([]),
  volume: z.number().min(0).max(1),
  sampleGoal: z.iso.date().optional(),
  projects: z.array(
    z.object({ id: z.string(), name: z.string(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) }),
  ),
  tasks: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      notes: z.string(),
      project: z.string(),
      date: isoDay,
      time: clock,
      status: z.enum(statuses),
      priority: whole.max(3),
      started: z.boolean().optional(),
      completed: z.boolean().optional(),
      sample: z.boolean().optional(),
      finishedAt: z.iso.date().optional(),
    }),
  ),
  goals: z.record(z.iso.date(), z.string()),
  farm: z.object({
    village: villageSchema.optional(),
    world: worldSchema.optional(),
    started: whole,
    last: whole,
    progressAt: whole,
    paused: z.boolean(),
    elapsed: z.number().min(0).max(800000),
    turn: whole,
    gardenUntil: whole.default(0),
    gardenNext: whole.default(0),
    coins: whole,
    xp: whole,
    crops: whole,
    friendship: whole,
    upgrades: z.array(z.string()),
    log: z.array(z.object({ at: whole, text: z.string() })),
  }),
})
export function decode(raw: string): Data {
  const result = schema.safeParse(JSON.parse(raw))
  if (!result.success) throw new Error('This file is not a valid Daybloom backup.')
  const { farm, ...workspace } = result.data
  if (workspace.station >= presets.length + workspace.customStations.length)
    workspace.station = defaultStation
  const world = farm.world ?? newWorld()
  // Preserve earlier saves. Start the automatic routine at the current room.
  if (!farm.world || world.stats.shift === undefined) {
    world.stats.shift = world.room === 6 ? 46 : world.room ? 37 : 0
    farm.elapsed = 0
    if (farm.crops > 0) world.bag[5] += farm.crops
  }
  // v0.3 used fixed appointments. Keep finished chapters, inventory, and
  // shipment totals. Begin the new correspondence with the first letter.
  if (!world.stats.postEdition) {
    world.stats.postEdition = 1
    farm.elapsed = 0
    if (world.chapter >= 6) world.stats.signal = 1
    if (world.chapter >= 7) world.stats.fitted = 1
    if (world.chapter >= 8) world.stats.homecoming = 1
    if (world.room > 0 && world.room < 6) world.stats.market = world.day
  }
  // Existing savings and skills stay earned. A parcel already on the ferry
  // must still reach the same address when the new mail rounds begin.
  if (world.stats.lastClassicLetter === undefined) {
    world.stats.lastClassicLetter = (world.stats.letters || 0) + Number(!!world.stats.parcel)
  }
  const restored = { ...farm, world }
  if (!farm.world || world.stats.legacyLevels === undefined) {
    world.stats.legacyLevels = Math.floor(farm.xp / 100)
    // Preserve the exact walking or sailing position from the faster clock.
    if (farm.elapsed) {
      const job = new Routine(restored).plan()
      const oldWalk = job.route.length * (job.boat || !world.perks.includes('Boots') ? 265 : 200)
      restored.elapsed = Math.round(
        farm.elapsed < oldWalk ? (farm.elapsed * job.walk) / oldWalk : job.walk + farm.elapsed - oldWalk,
      )
    }
  }
  return { ...workspace, farm: restored }
}
export async function load() {
  const raw = desktop ? await invoke<string | null>('load') : localStorage.getItem(key)
  return {
    data: raw === null ? starter() : decode(raw),
    checkpoint: desktop && raw ? (JSON.parse(raw).sync as unknown) : undefined,
  }
}
let queue = Promise.resolve()
export function persist(data: Data, sync?: unknown, backup?: Data, conflict = false) {
  queue = queue
    .catch(() => {})
    .then(async () => {
      const raw = JSON.stringify(desktop ? { ...data, sync } : data)
      if (desktop)
        await invoke('save', { data: raw, backup: backup ? JSON.stringify(backup) : null, conflict })
      else localStorage.setItem(key, raw)
    })
  return queue
}
export async function exportData(data: Data) {
  const raw = JSON.stringify(data, null, 2)
  if (desktop) return invoke<boolean>('export_workspace', { data: raw })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
  link.download = 'daybloom-backup.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  return true
}
export async function importData() {
  if (desktop) {
    const raw = await invoke<string | null>('import_workspace')
    return raw === null ? null : decode(raw)
  }
  const file = await new Promise<File | null>((resolve) => {
    const picker = document.createElement('input')
    picker.type = 'file'
    picker.accept = '.json'
    picker.onchange = () => resolve(picker.files?.[0] ?? null)
    picker.oncancel = () => resolve(null)
    picker.click()
  })
  return file ? decode(await file.text()) : null
}

export async function flushWrites() {
  let last
  do {
    last = queue
    await last
  } while (last !== queue)
}
