import { z } from 'zod'
import type { Farm } from '../farm'
import { region, townsfolk } from './map'
import { crops, items, num, prices } from './state'

export const actor = z.enum(['Pip', 'Bea', 'Maple', 'Ollie', 'Finch', 'Nell', 'Iona', 'Suri', 'Kit'])
export const names = actor.options
export const goods = [...items, ...crops.map((c) => c.name + ' seed')]
export const value = [...prices, ...crops.map((c) => c.cost)]
const stock = z.array(num).length(goods.length)
const wallet = z.object({ coins: num, stock })
const offer = z.object({ to: actor, item: num.max(goods.length - 1), price: num.min(1).max(999) })
const resident = z.object({
  ready: num,
  goal: z.string().max(140),
  inbox: z.array(z.string().max(300)).max(5),
  contacts: z.array(num).length(names.length),
  offer: offer.optional(),
})
const neighbor = wallet.extend({
  x: num.max(111),
  y: num.max(71),
  energy: num.max(200),
  water: num.max(50),
})
export const lifeSchema = z.object({
  people: z.array(resident).length(names.length),
  neighbors: z.array(neighbor).length(names.length - 1),
  market: wallet,
  board: z.array(z.string().max(240)).max(4),
})
export type Life = z.infer<typeof lifeSchema>
export const clock = (f: Farm) => (f.world.day - 1) * 1080 + Math.floor(f.world.time) - 360
const blank = () => goods.map(() => 0)

// Endowments exist exactly once, even across classic-mode interludes.
// Pip always uses the original save's pack, cash and location.
export function settlement(f: Farm): Life {
  const market = blank()
  for (const i of [5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 25, 30]) market[i] = 3
  crops.forEach((_, i) => (market[items.length + i] = 8))
  const kits = [
    [35, 36, 37, 38, 39, 7],
    [8, 8, 8, 15, 16],
    [13, 26],
    [11, 12],
    [7, 14],
    [16, 30],
    [11, 12],
    [14, 16],
  ]
  return {
    people: names.map((_, i) => ({
      ready: clock(f) + i * 3,
      goal: '',
      inbox: [],
      contacts: names.map(() => 0),
    })),
    neighbors: townsfolk({ ...f.world, room: 0 }).map(({ x, y }, i) => {
      const stock = blank()
      for (const item of kits[i]) stock[item]++
      return { x, y, stock, energy: 100, water: 5, coins: 35 }
    }),
    market: { stock: market, coins: 250 },
    board: [],
  }
}
export function residents(f: Farm, life = f.village?.life ?? settlement(f)) {
  const w = f.world
  return life.people.map((p, i) => ({
    name: names[i],
    ...p,
    ...(i
      ? life.neighbors[i - 1]
      : {
          x: w.x,
          y: w.y,
          coins: f.coins,
          stock: w.bag.concat(w.seeds),
          energy: w.energy,
          water: w.water,
        }),
    room: i ? 0 : w.room,
  }))
}
export function nextActor(life: Life) {
  return life.people.reduce((first, p, i) => (p.ready < life.people[first].ready ? i : first), 0)
}
export function location(f: Farm, p: { x: number; y: number; room: number }) {
  return region({ ...f.world, x: p.x, y: p.y, room: p.room })
}
export function autonomous(f: Farm) {
  return !!f.village?.enabled && (!f.village.plan || f.village.plan.version === 2)
}
export function focus(f: Farm) {
  return autonomous(f) ? nextActor(f.village?.life ?? settlement(f)) : 0
}
