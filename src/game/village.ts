import { actor, lifeSchema } from './residents'
import { z } from 'zod'
import type { Farm } from '../farm'
import type { Job } from './autoplay'
import { farmSky } from './garden'
import { region, townsfolk } from './map'
import { people, ready, seasons, seasonsOf, type World } from './state'
import { chapters, correspondents, currentStory } from './story'

export const cast = [{ name: 'Pip', job: 'Farmer' }, ...people, ...correspondents]
const id = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/)
const utterance = z.string().min(1).max(180)
export const beat = z
  .object({
    actor,
    goal: z.string().trim().min(1).max(140).optional(),
    pace: z.enum(['brief', 'steady', 'long']).optional(),
    params: z.record(id, z.string().min(1).max(60)).optional(),
    action: id,
    line: utterance,
    to: actor.optional(),
    recalled: z.array(z.string().max(900)).max(5),
  })
  .strict()
export const planSchema = z
  .object({
    id: z.uuid(),
    turn: z.int().nonnegative(),
    version: z.literal(2).optional(),
    beats: z.array(beat).min(1).max(3),
  })
  .strict()
  .refine(({ version, beats }) =>
    version === 2
      ? beats.length === 1 && !!beats[0].goal && !!beats[0].pace && !!beats[0].params
      : beats.length >= 2 && beats.every((b) => !b.params && !b.goal && !b.pace),
  )
export const villageSchema = z.object({
  enabled: z.boolean(),
  life: lifeSchema.optional(),
  changed: z.int().nonnegative(),
  plan: planSchema.optional(),
  receipt: z
    .object({ id: z.uuid(), turn: z.int().nonnegative(), outcome: z.string().max(1600) })
    .optional(),
})
export type Village = z.infer<typeof villageSchema>
export type Plan = z.infer<typeof planSchema>
export type Beat = z.infer<typeof beat>
export const crafts: Record<string, string> = {
  Bea: 'press_flowers',
  Maple: 'bake_buns',
  Ollie: 'smoke_trout',
  Finch: 'tune_chimes',
  Nell: 'paint_place_cards',
  Iona: 'light_lanterns',
  Suri: 'blow_glass_bells',
  Kit: 'fold_invitations',
}
export const actionName = (name: string) => name.replaceAll('_', ' ')
export const quote = (b: Beat) => b.actor + (b.to ? ' to ' + b.to : '') + ' · “' + b.line + '”'
export function choice(job: Job) {
  const contact = job.contact ?? cast.slice(1).find((c) => job.line?.startsWith(c.name + ' ·'))?.name
  return {
    action: job.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 64),
    label: job.label,
    contact,
    clue: job.line,
  }
}
// Construct this by inclusion. Neither the planner, activity log (task titles),
// chat history nor arbitrary contents of a save belong in a model prompt.
export function scene(f: Farm, jobs: Job[]) {
  const w = f.world
  const beds = Object.values(w.plots)
  const spots = townsfolk({ ...w, room: 0 })
  const location = (x: number, y: number) => region({ ...w, room: 0, x, y })
  return {
    turn: f.turn,
    day: w.day,
    minute: Math.floor(w.time),
    farm: {
      ripe: beds.filter(ready).length,
      dry: beds.filter((p) => p.crop >= 0 && !p.wet && !ready(p)).length,
      empty: beds.filter((p) => p.crop < 0).length,
      water: w.water,
      energy: w.energy,
      seeds: w.seeds.reduce((a, b) => a + b, 0),
      bonds: w.bonds,
    },
    season: seasons[seasonsOf(w.day)],
    weather: farmSky(f),
    story: currentStory(w).name,
    goals:
      chapters[w.chapter]?.goals
        .filter(([key, , total]) => (w.stats[key] || 0) < total)
        .map(([, goal]) => goal) ?? [],
    places: Object.fromEntries(
      cast.map(({ name }, i) => [name, i ? location(spots[i - 1].x, spots[i - 1].y) : region(w)]),
    ),
    table: cast
      .slice(1)
      .filter((c) => w.stats['table' + c.name])
      .map((c) => c.name),
    choices: jobs.map((j) => ({ ...choice(j), place: region({ ...w, x: j.tile[0], y: j.tile[1] }) })),
  }
}
export function approved(plan: Plan, jobs: Job[]) {
  const [pip, other, reply] = plan.beats
  const job = jobs.find((j) => choice(j).action === pip.action)
  if (!job || pip.actor !== 'Pip' || other.actor === 'Pip' || pip.to !== choice(job).contact) return
  if (pip.to) {
    if (reply || other.actor !== pip.to || other.to !== 'Pip' || other.action !== 'reply') return
  } else if (other.action === 'send_letter') {
    if (
      !reply ||
      !other.to ||
      other.to === 'Pip' ||
      other.to === other.actor ||
      other.to !== reply.actor ||
      reply.action !== 'reply' ||
      reply.to !== other.actor
    )
      return
  } else if (reply || other.to || other.action !== crafts[other.actor]) return
  return job
}
// Each neighbor makes one part of the long table. No free XP or currency.
export function villageOutcome(w: World, plan: Plan) {
  const b = plan.beats[1]
  if (b.action !== crafts[b.actor]) return plan.beats.slice(1).map(quote).join(' ')
  const s = w.stats
  s['table' + b.actor] = 1
  const line = b.actor + ' helped ' + actionName(b.action) + ' for the long table.'
  if (!cast.slice(1).every((c) => s['table' + c.name])) return line
  for (const c of cast.slice(1)) delete s['table' + c.name]
  s.suppers = (s.suppers || 0) + 1
  return line + ' All nine places are set for supper by the river.'
}
