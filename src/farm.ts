import { newWorld, type World } from './game/state'
import { encourage, gardenWeather, spells } from './game/garden'
import { Routine } from './game/autoplay'
import { villageOutcome, type Village } from './game/village'
export const SECOND = 1000
export const HOUR = 3600 * SECOND
export type Entry = { at: number; text: string }
export type Farm = {
  village?: Village
  started: number
  last: number
  progressAt: number
  paused: boolean
  elapsed: number
  turn: number
  gardenUntil: number
  gardenNext: number
  coins: number
  xp: number
  crops: number
  friendship: number
  log: Entry[]
  upgrades: string[]
  world: World
}
export const upgrades = [
  { id: 'cat', name: 'Barn cat', price: 100, effect: 'A ginger companion on the path.' },
  {
    id: 'bees',
    name: 'Honey bees',
    price: 250,
    effect: 'Bees visit your flowers. Earn twice as much per trade.',
  },
  { id: 'hen', name: 'Golden hen', price: 500, effect: 'A new flock member. Double each harvest.' },
]
export function newFarm(now: number): Farm {
  return {
    world: newWorld(),
    started: now,
    last: now,
    progressAt: now,
    paused: false,
    elapsed: 0,
    turn: 0,
    gardenUntil: 0,
    gardenNext: 0,
    coins: 50,
    xp: 0,
    crops: 0,
    friendship: 0,
    upgrades: [],
    log: [{ at: now, text: 'Pip moved into the farmhouse.' }],
  }
}
// Growth tapers gently, then settles. No exponential grind, and old
// levels and partial progress retain their original value.
export function rank(f: Farm) {
  const kept = f.world.stats.legacyLevels || 0
  let level = kept + 1,
    earned = f.xp - kept * 100,
    needed = 100
  while (needed < 400 && earned >= needed) {
    earned -= needed
    needed += 20
    level++
  }
  return { level: level + Math.floor(earned / needed), earned: earned % needed, needed }
}
export function condition(f: Farm) {
  const hours = (f.last - f.progressAt) / HOUR
  return { weeds: Math.max(0, Math.min(6, Math.floor(hours / 48))), broken: hours >= 7 * 24 }
}
export function note(f: Farm, text: string, at = f.last) {
  f.log.unshift({ at, text })
  if (f.log.length > 80) f.log.length = 80
}
// Move the simulation clock to each outcome, including during catch-up.
// Check weather at that instant so a reload can't extend a passing shower.
export function advance(f: Farm, now: number): Farm {
  if (now <= f.last) return f
  if (f.paused) {
    const gap = now - f.last
    return {
      ...f,
      last: now,
      progressAt: f.progressAt + gap,
      gardenUntil: f.gardenUntil ? f.gardenUntil + gap : 0,
      gardenNext: f.gardenUntil ? f.gardenNext + gap : 0,
    }
  }
  const next = { ...f, log: [...f.log], world: structuredClone(f.world) }
  const routine = new Routine(next)
  // After a long absence Pip rests. Never fast-forward through entire
  // seasons, or generate a queue of missed chores for the returning player.
  const end = Math.min(now, f.last + 90 * 60 * SECOND)
  while (next.last < end) {
    const job = routine.plan()
    if (job.waiting) break
    const work = Math.min(end - next.last, Math.max(0, job.duration - next.elapsed))
    next.elapsed += work
    next.last += work
    if (next.elapsed < job.duration) break
    next.elapsed = 0
    const outcome = routine.complete(job)
    const village = next.village
    if (village?.enabled && village.plan) {
      const { id, turn } = village.plan
      if (village.plan.version !== 2) note(next, villageOutcome(next.world, village.plan))
      next.village = {
        life: village.life,
        enabled: true,
        changed: village.changed,
        receipt: { id, turn, outcome },
      }
    }
    note(next, outcome)
    // Another decision needs the confirmed result in memory. A long
    // absence never turns into a burst of speculative paid calls.
    if (village?.enabled) break
  }
  next.last = now
  if (now >= next.gardenUntil) next.gardenUntil = next.gardenNext = 0
  return next
}

export function reward(f: Farm, done: boolean, task: string) {
  const { weeds, broken } = condition(f)
  f.progressAt = f.last
  if (weeds && !f.village?.enabled)
    note(f, broken ? 'Pip mended the gate and cleared the garden.' : 'Pip cleared the weeds.')
  if (done) {
    encourage(f)
    note(f, 'Finished “' + task + '” · ' + spells[gardenWeather(f)!].name + ' in the garden.')
  } else note(f, 'Started “' + task + '”.')
}
