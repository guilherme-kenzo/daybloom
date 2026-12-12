import { newWorld, maxEnergy, type World } from './game/state'
import { Routine } from './game/autoplay'
export const SECOND = 1000
export const HOUR = 3600 * SECOND
export type Entry = { at: number; text: string }
export type Farm = {
  started: number
  last: number
  progressAt: number
  paused: boolean
  elapsed: number
  turn: number
  boost: number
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
    boost: 0,
    coins: 50,
    xp: 0,
    crops: 0,
    friendship: 0,
    upgrades: [],
    log: [{ at: now, text: 'Pip moved into the farmhouse.' }],
  }
}
export function condition(f: Farm) {
  const hours = (f.last - f.progressAt) / HOUR
  return { weeds: Math.max(0, Math.min(10, Math.floor(hours / 2))), broken: hours >= 24 }
}
export function pace(f: Farm) {
  if (f.paused) return 0
  const { weeds, broken } = condition(f)
  return broken ? 0 : weeds ? 0.5 : 1 + f.boost
}
export function note(f: Farm, text: string, at = f.last) {
  f.log.unshift({ at, text })
  if (f.log.length > 80) f.log.length = 80
}
// Advance to each wear threshold separately so sleeping and live play agree.
export function advance(f: Farm, now: number): Farm {
  if (now <= f.last) return f
  const next = { ...f, log: [...f.log], world: structuredClone(f.world) }
  const routine = new Routine(next)
  if (next.paused) {
    next.progressAt += now - next.last
    next.last = now
    return next
  }
  while (next.last < now) {
    const speed = pace(next)
    if (!speed) {
      next.last = now
      break
    }
    const threshold = next.progressAt + (condition(next).weeds ? 24 : 2) * HOUR
    const until = Math.min(now, threshold)
    let total = next.elapsed + (until - next.last) * speed
    while (total >= 4200) {
      const job = routine.plan()
      if (total < job.duration) break
      total -= job.duration
      note(next, routine.complete(job), Math.round(until - total / speed))
    }
    next.elapsed = total
    next.last = until
    if (until === threshold) {
      next.boost = 0
      note(
        next,
        condition(next).broken
          ? 'The garden gate broke. Pip is waiting for task progress.'
          : 'Weeds are growing. Start or finish a task to help Pip.',
      )
    }
  }
  return next
}
export function reward(f: Farm, done: boolean, task: string) {
  const { weeds, broken } = condition(f)
  f.progressAt = f.last
  f.boost = Math.min(3, f.boost + (done ? 0.5 : 0.25))
  f.xp += done ? 25 : 5
  if (done) f.coins += 15
  if (f.world) {
    const w = f.world
    w.energy = Math.min(maxEnergy(w), w.energy + (done ? 30 : 10))
    if (done) {
      w.seeds[(w.stats.tasks || 0) % 5] += 3
      w.stats.tasks = (w.stats.tasks || 0) + 1
    }
  }
  if (weeds) note(f, broken ? 'Pip mended the gate and cleared the garden.' : 'Pip cleared the weeds.')
  note(f, done ? 'Finished “' + task + '” · +25 XP, +15 coins' : 'Started “' + task + '” · +5 XP')
}
