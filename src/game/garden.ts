import type { Farm } from '../farm'
import { count, crops, ready, seasonsOf, weather, type World } from './state'

const MINUTE = 60_000
export const SPELL = 20 * MINUTE
export const GARDEN_COST = 4000

// A local change of weather. It cannot change a fishing spot, a journey
// already underway, or the valley's forecast for the rest of the day.
function opportunity(w: World) {
  const beds = Object.values(w.plots)
  const dry = beds.find((p) => p.crop >= 0 && !ready(p) && !p.wet)
  if (dry)
    return {
      kind: seasonsOf(w.day) === 3 ? 'thaw' : 'shower',
      plant: dry,
    } as const
  const seed = beds.find((p) => p.wet && p.crop >= 0 && p.age === 0 && crops[p.crop].days > 1)
  return seed ? ({ kind: 'sprout', plant: seed } as const) : ({ kind: 'bloom' } as const)
}
export const spells = {
  shower: {
    name: 'Soft rain',
    line: 'A little rain for the seedlings',
    detail: 'A passing shower waters thirsty beds.',
  },
  thaw: {
    name: 'Gentle thaw',
    line: 'A little thaw in the garden',
    detail: 'Melting frost moistens the roots.',
  },
  sprout: {
    name: 'Warm soil',
    line: 'A little warmth for the seeds',
    detail: 'Damp seeds can sprout a morning early.',
  },
  bloom: {
    name: 'Full baskets',
    line: 'A good breeze for the harvest',
    detail: 'Pip can gather an extra fruit at harvest.',
  },
}
export function gardenWeather(f: Farm) {
  if (f.last >= f.gardenUntil) return null
  return opportunity(f.world).kind
}
export function farmSky(f: Farm) {
  return gardenWeather(f) === 'shower' ? 'Rain' : weather(f.world.day)
}
export function encourage(f: Farm) {
  if (!gardenWeather(f)) f.gardenNext = f.last + MINUTE
  f.gardenUntil = f.last + SPELL
  count(f.world, 'tasks')
}
// Apply help after a job, before planning the next one. A completion
// refreshes the window but never moves the next opportunity forward.
export function tend(f: Farm, harvested?: number) {
  if (f.last < f.gardenNext || f.last >= f.gardenUntil) return ''
  const w = f.world,
    event = opportunity(w)
  let line: string
  if (event.kind === 'bloom') {
    if (harvested === undefined) return ''
    w.bag[harvested + 5]++
    count(w, 'item' + (harvested + 5))
    line = 'Pip found one more ' + crops[harvested].name.toLowerCase() + ' under the leaves.'
  } else {
    const p = event.plant
    const name = crops[p.crop].name.toLowerCase()
    if (event.kind === 'sprout') {
      p.age = 1
      line = 'A ' + name + ' seed sprouted early in the warm soil.'
    } else {
      p.wet = true
      count(w, 'water')
      line = (event.kind === 'thaw' ? 'Melting frost' : 'A shower') + ' watered the ' + name + ' bed.'
    }
  }
  f.gardenNext = f.last + 5 * MINUTE
  count(w, 'gardenHelps')
  return ' ' + line
}

export const borders = [
  ['Primroses', 'Bluebells', 'Wild violets'],
  ['Sunflowers', 'Sweet peas', 'Cornflowers'],
  ['Marigolds', 'Copper mums', 'Purple asters'],
  ['Holly', 'Snowdrops', 'Winter heather'],
]
export function borderName(id: number) {
  return borders[Math.floor(id / 3)][id % 3]
}
// A mature farm keeps a float for tools, supplies and all three companions.
// Only new income above it goes to the village. Existing savings stay intact.
export function shareSurplus(f: Farm, previous: number) {
  const surplus = f.coins - Math.max(previous, 1500)
  if (surplus <= 0) return ''
  f.coins -= surplus
  const w = f.world,
    s = w.stats
  count(w, 'gardenFund', surplus)
  const line = ' ' + surplus + ' coins went to the village garden.'
  if (s.gardenFund < GARDEN_COST) return line
  count(w, 'borders', Math.floor(s.gardenFund / GARDEN_COST))
  s.gardenFund %= GARDEN_COST
  const patch = (s.borders - 1) % 4
  const flower = seasonsOf(w.day) * 3 + ((Math.floor((s.borders - 1) / 4) + patch) % 3)
  s['border' + patch] = flower
  return line + ' ' + borderName(flower) + ' now line the farm path.'
}
