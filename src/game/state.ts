import { z } from 'zod'
import type { Farm } from '../farm'

export const crops = [
  { name: 'Carrot', days: 1, cost: 4, sell: 12, season: 0 },
  { name: 'Cabbage', days: 2, cost: 7, sell: 23, season: 3 },
  { name: 'Strawberry', days: 3, cost: 14, sell: 42, season: 1 },
  { name: 'Wheat', days: 1, cost: 5, sell: 13, season: 1 },
  { name: 'Pumpkin', days: 4, cost: 20, sell: 72, season: 2 },
]
export const items = [
  'Hoe',
  'Watering can',
  'Wood axe',
  'Pickaxe',
  'Fishing rod',
  ...crops.map((c) => c.name),
  'Timber',
  'Stone',
  'Sun crystal',
  'River trout',
  'Wild berries',
  'Egg',
  'Bread',
  'Berry jam',
  'Seeds',
  'Pack',
  'Hen',
  'Cow',
  'Cat',
  'Sprout',
  'Sunflowers',
  'Milk',
  'Moon carp',
  'Cheese',
  'Sprinkler',
  'Lamp',
  'Honey',
  'Star fragment',
  'Mushroom',
  'Pearl',
  'Honey cake',
]
export const prices = [
  0,
  0,
  0,
  0,
  0,
  ...crops.map((c) => c.sell),
  5,
  4,
  40,
  24,
  8,
  15,
  32,
  45,
  0,
  0,
  0,
  0,
  0,
  0,
  18,
  30,
  65,
  68,
  0,
  0,
  38,
  0,
  14,
  100,
  105,
]
export const treats: Record<number, number> = {
  5: 8,
  6: 12,
  7: 15,
  9: 25,
  14: 6,
  15: 10,
  16: 32,
  17: 45,
  25: 20,
  27: 50,
  30: 24,
  32: 10,
  34: 100,
}
export const seasons = ['Spring', 'Summer', 'Autumn', 'Winter']
export const skills = ['Growing', 'Gathering', 'Angling', 'Artisan']
export const tools = ['Interact', 'Hoe', 'Water', 'Seeds', 'Axe', 'Pickaxe', 'Fish']
export const icons = [23, 0, 1, 18, 2, 3, 4]
export const toolHints = [
  'Interact',
  'Hoe · clear tilled soil',
  'Water · refill at any bank',
  'Seeds · plant a row',
  'Axe · save 2 energy',
  'Pickaxe · save 2 energy',
  'Fish · cast farther',
]
export const favors = [
  'Two free seeds every morning',
  'A fresh loaf every morning',
  'A larger target when fishing',
  'One extra crystal per vein',
]
export const closeFriends = (w: World, i: number) => w.bonds[i] >= 10
export const cargo: { name: string; destination: string; cost: Cost; gold: number; story: string }[] = [
  {
    name: 'The orchard route',
    destination: 'Rosebank',
    cost: [
      [5, 6],
      [7, 4],
      [17, 1],
    ],
    gold: 600,
    story: 'The orchard school would love a picnic basket for its first outing.',
  },
  {
    name: 'A winter pantry',
    destination: 'Fir Hollow',
    cost: [
      [16, 3],
      [27, 2],
      [9, 2],
    ],
    gold: 850,
    story: 'The lighthouse keepers are stocking their pantry before the next storm.',
  },
  {
    name: 'A constellation',
    destination: 'Tidepool Bay',
    cost: [
      [33, 1],
      [26, 3],
      [12, 4],
    ],
    gold: 1200,
    story: 'The coastal guild is making a stained glass map of the night sky.',
  },
  {
    name: 'An evening feast',
    destination: 'Bramblewick',
    cost: [
      [34, 2],
      [30, 2],
      [32, 4],
    ],
    gold: 1400,
    story: 'The village is hosting a supper for friends from both shores.',
  },
]
export const seasonsOf = (day: number) => Math.floor((day - 1) / 7) % 4
export const weather = (day: number) =>
  day % 5 === 3 || day % 7 === 6 ? (seasonsOf(day) === 3 ? 'Snow' : 'Rain') : 'Clear'
export const key = (x: number, y: number) => x + ',' + y
export const point = (id: string) => id.split(',').map(Number) as [number, number]
export const num = z.number().int().nonnegative()
const numbers = z.array(num)
const pos = z.number().min(0).max(65)
export const worldSchema = z.object({
  day: num.min(1),
  time: z.number().min(360).max(1440),
  energy: num.max(200),
  water: num.max(50),
  x: pos,
  y: pos,
  room: num.max(6),
  facing: num.max(3),
  seed: num.max(4),
  bag: numbers.length(items.length),
  seeds: numbers.length(5),
  skills: numbers.length(4),
  plots: z.record(
    z.string().regex(/^\d+,\d+$/),
    z.object({ crop: z.number().int().min(-1).max(4), age: num, wet: z.boolean() }),
  ),
  depletion: z.record(z.string(), num),
  machines: z.record(z.string(), z.enum(['lamp', 'sprinkler'])),
  bonds: numbers.length(4),
  talked: numbers.length(4),
  given: numbers.length(4),
  requests: numbers.length(4),
  chapter: num.max(8),
  stats: z.record(z.string(), num),
  perks: z.array(z.string()),
  mine: num.max(5),
  best: num.max(5),
  hens: num.max(6),
  cows: num.max(4),
  fed: num,
  collected: num,
  pet: num,
  autoTicks: num,
  completedDay: num,
  history: z.array(z.string()).max(40),
  sound: z.boolean(),
})
export type World = z.infer<typeof worldSchema>
export type Plot = World['plots'][string]
export type Cost = [number, number][]
export type Scene =
  | 'pack'
  | 'journal'
  | 'map'
  | 'guide'
  | 'home'
  | 'market'
  | 'bakery'
  | 'barn'
  | 'brew'
  | 'talk'
  | 'fish'
  | 'night'
  | 'mine'
  | 'festival'
  | 'craft'
  | 'seeds'
  | 'well'
  | 'tools'
  | 'beacon'
  | 'mill'
  | 'friends'
  | 'radio'
  | 'pause'
export const ready = (plot: Plot) => plot.crop >= 0 && plot.age >= crops[plot.crop].days
export const maxEnergy = (w: World) =>
  100 +
  Math.min(50, Math.floor(w.skills.reduce((a, b) => a + b, 0) / 50) * 5) +
  (w.perks.includes('Boots') ? 30 : 0)
export const maxWater = (w: World) => (w.perks.includes('Copper can') ? 40 : 15)
export function newWorld(): World {
  const bag = items.map(() => 0)
  bag[16] = 2
  bag[14] = 3
  const plots: World['plots'] = {}
  for (let y = 18; y <= 21; y++)
    for (let x = 12; x <= 24; x++) {
      if (x >= 17 && x <= 19) continue
      const crop = x < 17 ? [5, 6, 5, 7][y - 18] - 5 : [3, 4, 2, 1][y - 18]
      if ((x === 12 && y === 18) || (x >= 22 && y >= 20)) continue
      plots[key(x, y)] = {
        crop,
        age: y === 19 && x >= 20 ? 2 : y === 20 && x < 17 ? 0 : crops[crop].days,
        wet: (x + y) % 4 === 0,
      }
    }
  const four = () => [0, 0, 0, 0]
  return {
    day: 1,
    time: 420,
    energy: 100,
    water: 15,
    x: 18,
    y: 18,
    room: 0,
    facing: 0,
    seed: 0,
    bag,
    seeds: [10, 5, 4, 6, 3],
    skills: four(),
    plots,
    depletion: {},
    machines: {},
    bonds: four(),
    talked: four(),
    given: four(),
    requests: four(),
    chapter: 0,
    stats: {},
    perks: [],
    mine: 0,
    best: 0,
    hens: 1,
    cows: 0,
    fed: 0,
    collected: 0,
    pet: 0,
    autoTicks: 0,
    completedDay: 0,
    history: ['You inherited Starling Farm and the key to a long-dark lantern.'],
    sound: true,
  }
}
export function record(w: World, line: string) {
  w.history.unshift(seasons[seasonsOf(w.day)] + ' ' + (((w.day - 1) % 7) + 1) + ' · ' + line)
  w.history.length = Math.min(w.history.length, 40)
}
export function count(w: World, id: string, n = 1) {
  w.stats[id] = (w.stats[id] || 0) + n
}
export function gain(w: World, id: number, n = 1) {
  w.bag[id] += n
  count(w, 'item' + id, n)
}
export const has = (w: World, cost: Cost) => cost.every(([id, n]) => w.bag[id] >= n)
export function pay(w: World, cost: Cost) {
  for (const [id, n] of cost) w.bag[id] -= n
}
export function grow(w: World) {
  for (const [k, p] of Object.entries(w.plots)) {
    const [x, y] = point(k)
    if (p.crop >= 0 && !ready(p) && p.wet) p.age++
    p.wet =
      weather(w.day) === 'Rain' ||
      Object.entries(w.machines).some(([s, type]) => {
        const [a, b] = point(s)
        return type === 'sprinkler' && Math.abs(a - x) <= 2 && Math.abs(b - y) <= 2
      })
  }
}
// The calendar advances only when the player rests. Pip can look after real plots
// on the planner, without skipping a festival or consuming the player's supplies.
export function tend(w: World) {
  if (++w.autoTicks % 4 !== 0) return
  for (const p of Object.values(w.plots)) {
    if (p.crop >= 0 && !ready(p)) {
      if (p.wet) p.age++
      p.wet = true
    }
  }
}
export function nextDay(w: World, late = false) {
  w.day++
  w.time = 360
  w.energy = Math.floor(maxEnergy(w) * (late ? 0.75 : 1))
  w.water = maxWater(w)
  w.x = 13
  w.y = 16
  w.facing = 0
  w.room = 0
  w.mine = 0
  grow(w)
  for (const [k, end] of Object.entries(w.depletion)) if (end <= w.day) delete w.depletion[k]
  if (w.perks.includes('Apiary')) gain(w, 30)
  if (closeFriends(w, 0)) w.seeds[w.day % 5] += 2
  if (closeFriends(w, 1)) gain(w, 16)
  record(w, late ? 'Pip came home after midnight.' : 'A new morning at Starling Farm.')
}
export const people = [
  {
    name: 'Bea',
    job: 'Seed keeper',
    likes: 7,
    lines: [
      'My grandmother planted the first cherry by the river. I still save her seeds in blue envelopes.',
      'Water your beds before bed. Rain takes care of every plot outdoors.',
      'I found the pattern for the lantern glass in Grandma’s seed book. Little stars, all in a row.',
    ],
    orders: [
      [5, 4],
      [6, 3],
      [7, 4],
    ],
  },
  {
    name: 'Maple',
    job: 'Baker',
    likes: 30,
    lines: [
      'I open the oven before dawn. Follow the cinnamon up the path and you’ll find me.',
      'Two sheaves of wheat make a loaf. You can use the stove in your cottage.',
      'The night we light the beacon, I’m baking a cake big enough for both banks.',
    ],
    orders: [
      [8, 3],
      [15, 2],
      [17, 2],
    ],
  },
  {
    name: 'Ollie',
    job: 'Ferryman',
    likes: 16,
    lines: [
      'The old river route used to sparkle all the way home. Now it’s dark past the last bend.',
      'I fish below the western pier. Moon carp bite around sundown and on rainy days.',
      'I’ve kept my boat ready. Once that lantern shines, we can run the night crossing again.',
    ],
    orders: [
      [13, 2],
      [26, 1],
      [33, 1],
    ],
  },
  {
    name: 'Finch',
    job: 'Crystal smith',
    likes: 12,
    lines: [
      'The lens above the river cracked in a storm. The five shards fell into the old mine.',
      'Break three rocks to uncover the next ladder. Check the gilded chest on every floor.',
      'A crystal remembers sunlight even underground. That’s how our beacon keeps burning.',
    ],
    orders: [
      [11, 5],
      [12, 3],
      [10, 12],
    ],
  },
]
export interface Recipe {
  id: number
  cost: Cost
  place: string
}
export const recipes: Recipe[] = [
  { id: 16, cost: [[8, 2]], place: 'Kitchen' },
  { id: 17, cost: [[14, 3]], place: 'Kitchen' },
  { id: 27, cost: [[25, 2]], place: 'Kitchen' },
  {
    id: 34,
    cost: [
      [30, 1],
      [15, 1],
      [8, 2],
    ],
    place: 'Kitchen',
  },
  {
    id: 28,
    cost: [
      [11, 4],
      [12, 1],
    ],
    place: 'Workshop',
  },
  {
    id: 29,
    cost: [
      [10, 3],
      [14, 1],
    ],
    place: 'Workshop',
  },
]
export const upgradesList: { name: string; effect: string; cost: Cost; gold: number }[] = [
  {
    name: 'Copper can',
    effect: 'Water a 3 × 3 area. Holds 40 charges.',
    cost: [
      [11, 6],
      [12, 1],
    ],
    gold: 80,
  },
  {
    name: 'Steel tools',
    effect: 'Gather double timber, stone and crystal.',
    cost: [
      [10, 8],
      [12, 2],
    ],
    gold: 120,
  },
  {
    name: 'Silk line',
    effect: 'A wider fishing target and better pearl odds.',
    cost: [
      [13, 3],
      [14, 2],
    ],
    gold: 90,
  },
  {
    name: 'Boots',
    effect: 'Move faster and gain 30 maximum energy.',
    cost: [
      [10, 4],
      [6, 3],
    ],
    gold: 120,
  },
  {
    name: 'Apiary',
    effect: 'Collect one jar of honey each morning.',
    cost: [
      [10, 10],
      [7, 3],
    ],
    gold: 180,
  },
  {
    name: 'Star press',
    effect: 'Double the output of your kitchen.',
    cost: [
      [11, 12],
      [12, 4],
    ],
    gold: 300,
  },
]
interface Chapter {
  name: string
  story: string
  goals: [string, string, number][]
  gold: number
}
export const chapters: Chapter[] = [
  {
    name: 'A fresh start',
    story: 'The cottage is yours now. Bring the abandoned garden back to life.',
    goals: [
      ['harvest', 'Harvest ripe crops', 3],
      ['plant', 'Plant seeds', 2],
      ['water', 'Water plots', 2],
    ],
    gold: 60,
  },
  {
    name: 'Across the river',
    story: 'Walk east across the bridge. The people of Bramblewick know why the old beacon went dark.',
    goals: [
      ['met', 'Meet the villagers', 4],
      ['sale', 'Sell goods at the market', 3],
    ],
    gold: 85,
  },
  {
    name: 'The last ferry',
    story: 'Ollie needs supplies for the night crossing. Fish from the river or lake and gather timber.',
    goals: [
      ['fish', 'Land a fish', 2],
      ['item10', 'Gather timber', 8],
    ],
    gold: 90,
  },
  {
    name: 'Five lost stars',
    story:
      'Repair the mine entrance in the northeast with 6 timber and 4 stone. Recover one fragment from each chest.',
    goals: [['item31', 'Recover star fragments', 5]],
    gold: 180,
  },
  {
    name: 'New roots',
    story: 'Prepare for the village supper. Care for the barn and make a meal at your kitchen.',
    goals: [
      ['feed', 'Feed your animals', 2],
      ['cook', 'Cook recipes', 3],
      ['item15', 'Gather eggs', 1],
    ],
    gold: 100,
  },
  {
    name: 'An open door',
    story: 'The villagers are ready to help. Share gifts and bring them their requests.',
    goals: [
      ['order', 'Deliver requests', 3],
      ['gift', 'Give gifts', 4],
    ],
    gold: 120,
  },
  {
    name: 'Light the way',
    story:
      'Craft garden lamps at the workshop and place them outside. Take 3 sun crystals and your 5 fragments to the beacon south of town.',
    goals: [
      ['lamp', 'Place lamps', 3],
      ['lit', 'Rebuild the beacon', 1],
    ],
    gold: 250,
  },
  {
    name: 'Lantern night',
    story: 'Return to the beacon after 6 PM. Ring the ferry bell and bring the valley together.',
    goals: [['festival', 'Celebrate with the village', 1]],
    gold: 500,
  },
]
export function chapterReady(w: World) {
  return !!chapters[w.chapter]?.goals.every(([k, , n]) => (w.stats[k] || 0) >= n)
}
export function award(f: Farm, w: World, skill: number, points: number) {
  w.skills[skill] += points
  f.xp += points
}
