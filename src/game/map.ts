import { deliveryFor } from './story'
import { key, point, type World } from './state'
export type XY = [number, number]
export type Kind =
  | 'school'
  | 'lighthouse'
  | 'guild'
  | 'observatory'
  | 'post'
  | 'apiary'
  | 'kiosk'
  | 'lanternTree'
  | 'shoal'
  | 'mirror'
  | 'house'
  | 'market'
  | 'bakery'
  | 'mill'
  | 'barn'
  | 'mine'
  | 'well'
  | 'beacon'
  | 'sign'
  | 'lamp'
  | 'oak'
  | 'pine'
  | 'cherry'
  | 'apple'
  | 'bush'
  | 'rock'
  | 'ore'
  | 'stump'
  | 'chest'
  | 'rail'
  | 'exit'
  | 'ladder'
  | 'bed'
  | 'stove'
  | 'bench'
  | 'rug'
  | 'table'
  | 'mushroom'
  | 'sprinkler'
  | 'villager'
  | 'hen'
  | 'cow'
  | 'cat'
  | 'weed'
export type Thing = { kind: Kind; x: number; y: number; id: string; variant: number }
export function thing(kind: Kind, x: number, y: number, variant = 0): Thing {
  return { kind, x, y, variant, id: kind + ':' + key(x, y) }
}
export const hash = (x: number, y: number, seed = 0) => {
  const a = Math.sin(x * 94.692 + y * 77.73 + seed * 342.243) * 43758.5453
  return a - Math.floor(a)
}
export const landmarks: [Kind, string, number, number][] = [
  ['house', 'Starling Farm', 13, 15],
  ['barn', 'Clover Barn', 24, 14],
  ['market', 'Bramble Market', 40, 14],
  ['bakery', 'Maple’s Bakery', 50, 14],
  ['mill', 'Windfall Mill', 51, 24],
  ['mine', 'Starlit Mine', 44, 6],
  ['beacon', 'Ferry Beacon', 43, 31],
  ['well', 'Farm well', 19, 15],
  ['school', 'Rosebank School', 76, 14],
  ['observatory', 'Starwatch', 96, 11],
  ['guild', 'Tidepool Glassworks', 96, 29],
  ['lighthouse', 'Fir Hollow Light', 77, 54],
  ['post', 'Alder Post', 46, 55],
  ['apiary', 'Honeymead', 17, 55],
  ['lanternTree', 'The Letter Tree', 67, 25],
  ['kiosk', 'Ferry house', 51, 32],
]
export const places: [string, number, number][] = [
  ['Home', 13, 16],
  ['Barn', 24, 15],
  ['Market', 40, 15],
  ['Bakery', 50, 15],
  ['Windmill', 51, 25],
  ['Mines', 44, 7],
  ['Beacon', 43, 32],
  ['Fishing pier', 16, 33],
  ['Wildwood', 6, 18],
  ...landmarks.slice(8).map(([, name, x, y]): [string, number, number] => [name, x, y + 1]),
  ['Landing pier', 48, 37],
  ['Orchard pier', 76, 37],
  ['Guild pier', 96, 37],
  ['South pier', 74, 47],
]
export const width = 112,
  height = 72
export const docks: XY[] = [
  [48, 37],
  [76, 37],
  [74, 47],
  [96, 37],
]
// The four piers all meet the deep channel. Keep every water step explicit
// so the map, the crossing and a resumed save agree on the boat's position.
export function crossing(from: number, to: number) {
  let [x, y] = docks[from]
  const [a, b] = docks[to],
    path: XY[] = []
  while (y !== 42) {
    y += Math.sign(42 - y)
    path.push([x, y])
  }
  while (x !== a) {
    x += Math.sign(a - x)
    path.push([x, y])
  }
  while (y !== b) {
    y += Math.sign(b - y)
    path.push([x, y])
  }
  return path
}
export const grid = (room: number): XY =>
  room === 0 ? [width, height] : room === 6 ? [17, 13] : [25, 19]
export const directions: XY[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
]
export function region(w: World) {
  if (w.room === 6) return 'Farmhouse'
  if (w.room > 0) return 'Starlit Mine · ' + w.room
  if (w.y >= 38 && w.y <= 46 && w.x >= 42) return 'Lantern Sound'
  if (w.y >= 47) return w.x < 31 ? 'Honeymead' : w.x < 61 ? 'Alder Wood' : 'Fir Hollow'
  if (w.x >= 86) return w.y <= 19 ? 'Starwatch Hill' : 'Tidepool Bay'
  if (w.x >= 63) return w.x <= 71 && w.y > 19 ? 'Letter Grove' : 'Rosebank'
  if (w.x >= 57) return 'Willow Narrows'
  if (w.x < 9) return 'Wildwood'
  if (w.y > 27 && w.x < 29) return 'Honey Lake'
  if (w.x > 34 && w.y < 9) return 'Crystal Ridge'
  if (w.x > 34 && w.y >= 28) return 'Lantern Landing'
  if (w.x > 34) return 'Bramblewick'
  if (w.x >= 29) return 'Silver Run'
  return 'Starling Farm'
}
export function ground(x: number, y: number, room = 0) {
  if (room) return room === 6 ? 'floor' : 'cave'
  const river = 31 + 1.3 * Math.sin((y - 16) * 0.24)
  if (x >= 27 && x <= 36 && y >= 16 && y <= 18) return 'bridge'
  if (x >= 15 && x <= 17 && y >= 29 && y <= 33) return 'pier'
  if (x >= 56 && x <= 65 && y >= 16 && y <= 18) return 'bridge'
  if (x >= 27 && x <= 36 && y >= 56 && y <= 58) return 'bridge'
  if (x >= 36 && x <= 38 && y >= 32 && y <= 57) return 'pier'
  if (
    (((x >= 47 && x <= 49) || (x >= 75 && x <= 77) || (x >= 95 && x <= 97)) && y >= 33 && y <= 37) ||
    (x >= 73 && x <= 75 && y >= 47 && y <= 51)
  )
    return 'pier'
  if (x >= 39) {
    const north = 35.8 + 1.5 * Math.sin(x * 0.31),
      south = 49.7 + 1.7 * Math.cos(x * 0.23)
    if (
      (y >= north && y <= south) ||
      (y < 36 && Math.abs(x - 60 - 1.35 * Math.cos(y * 0.34)) < 2.3) ||
      (x > 85 && y < 20 && Math.hypot((x - 86) / 4, (y - 9) / 6) < 1) ||
      (y > 49 && Math.hypot((x - 101) / 14, (y - 61) / 6) < 1)
    )
      return 'water'
    if (
      (y >= north - 1.4 && y <= south + 1.7) ||
      (y < 36 && Math.abs(x - 60 - 1.35 * Math.cos(y * 0.34)) < 3.2)
    )
      return 'sand'
  }
  const lake = Math.hypot((x - 17) / 11, (y - 37) / 7)
  if (Math.abs(x - river) < 2.45 + Math.sin(y * 0.6) * 0.45 || lake < 1 + 0.05 * Math.sin(x * 0.9))
    return 'water'
  if ((x >= 28 && x <= 35) || (lake < 1.1 && y >= 29)) return 'sand'
  if (
    (x >= 53 && x <= 99 && y >= 16 && y <= 18) ||
    (x >= 95 && x <= 97 && y >= 12 && y <= 34) ||
    (x >= 75 && x <= 77 && y >= 15 && y <= 34) ||
    (x >= 65 && x <= 98 && y >= 26 && y <= 27) ||
    (x >= 43 && x <= 53 && y >= 32 && y <= 33) ||
    (x >= 64 && x <= 100 && y >= 31 && y <= 32) ||
    (x >= 73 && x <= 75 && y >= 51 && y <= 58) ||
    (x >= 10 && x <= 82 && y >= 56 && y <= 58) ||
    (x >= 4 && x <= 5 && y >= 17 && y <= 57) ||
    (Math.abs(y - 16.65) < 1.18 && x > 4 && x <= 53) ||
    (x >= 17 && x <= 19 && y >= 16 && y <= 24) ||
    (x >= 15 && x <= 17 && y > 23 && y < 32) ||
    (y >= 23 && y <= 24 && x > 5 && x < 27) ||
    (x === 13 && y === 15) ||
    (x === 24 && y === 15) ||
    (x >= 43 && x <= 45 && y >= 7 && y <= 33) ||
    (x >= 38 && x <= 52 && y >= 14 && y <= 18) ||
    (x >= 40 && x <= 52 && y >= 25 && y <= 26) ||
    (x >= 40 && x <= 46 && y >= 31 && y <= 33) ||
    (x === 19 && y >= 6 && y <= 15)
  )
    return 'path'
  return 'grass'
}
export function arable(x: number, y: number) {
  return x >= 10 && x <= 26 && y >= 18 && y <= 22 && (x <= 16 || x >= 20)
}
export function waterAt(x: number, y: number) {
  return ground(x, y) === 'water'
}
export function outdoors() {
  const all: Thing[] = landmarks.map(([k, , x, y]) => thing(k, x, y))
  const add = (kind: Kind, x: number, y: number, v = 0) => all.push(thing(kind, x, y, v))
  for (const [x, y] of [
    [10, 15],
    [16, 15],
    [21, 14],
    [27, 14],
    [27, 18],
    [36, 18],
    [37, 14],
    [53, 14],
    [39, 25],
    [45, 29],
    [11, 23],
    [25, 23],
    [14, 29],
    [18, 29],
    [47, 6],
    [41, 6],
  ])
    add('lamp', x, y)
  for (const [x, y] of [
    [8, 16],
    [26, 16],
    [37, 18],
    [42, 9],
    [46, 26],
    [17, 26],
  ])
    add('sign', x, y)
  for (const [x, y] of [
    [8, 14],
    [17, 13],
    [26, 9],
    [8, 23],
    [39, 21],
    [49, 29],
    [36, 25],
    [21, 28],
    [12, 28],
    [54, 16],
  ])
    add('cherry', x, y)
  for (const [x, y] of [
    [10, 10],
    [14, 8],
    [22, 8],
    [7, 20],
    [27, 21],
    [9, 26],
    [23, 26],
    [55, 20],
    [36, 13],
    [39, 8],
    [48, 8],
    [22, 12],
  ])
    add('apple', x, y)
  for (const [x, y] of [
    [9, 18],
    [9, 15],
    [21, 15],
    [27, 15],
    [13, 25],
    [24, 25],
    [39, 18],
    [51, 18],
    [37, 23],
    [49, 25],
    [14, 10],
    [17, 9],
  ])
    add('bush', x, y)
  for (let x = 10; x <= 26; x++) {
    if (x !== 13 && x !== 23 && (x <= 15 || x >= 21)) add('rail', x, 22)
    if (x > 20 && x !== 24) add('rail', x, 10)
  }
  for (let y = 18; y < 22; y++) for (const x of [10, 26]) if (y !== 20) add('rail', x, y, 1)
  for (let x = 36; x <= 53; x++) if (x < 42 || x > 46) add('rail', x, 27)
  for (const [x, y] of [
    [6, 12],
    [6, 19],
    [7, 22],
    [8, 25],
    [26, 25],
    [25, 27],
    [22, 26],
    [15, 27],
    [20, 28],
    [7, 15],
    [20, 11],
    [38, 20],
    [42, 22],
    [39, 23],
    [47, 23],
    [48, 28],
    [55, 11],
    [40, 7],
    [50, 7],
  ])
    add('rock', x, y)
  for (const [x, y] of [
    [6, 14],
    [27, 12],
    [6, 25],
    [38, 28],
    [8, 29],
  ])
    add('stump', x, y)
  for (const [x, y] of [
    [55, 15],
    [65, 15],
    [73, 15],
    [79, 15],
    [84, 18],
    [93, 13],
    [99, 13],
    [73, 31],
    [79, 31],
    [93, 31],
    [99, 31],
    [46, 33],
    [50, 33],
    [72, 52],
    [78, 56],
    [43, 56],
    [49, 56],
    [14, 56],
    [20, 56],
    [64, 25],
    [70, 25],
    [38, 38],
    [36, 48],
    [27, 55],
    [36, 55],
    [58, 56],
    [66, 58],
  ])
    add('lamp', x, y)
  for (const x of [66, 70, 82]) for (const y of [7, 11, 14, 22]) add(y === 14 ? 'cherry' : 'apple', x, y)
  for (const x of [73, 80, 91, 100]) add('cherry', x, 22)
  for (const [x, y] of [
    [89, 27],
    [102, 31],
    [53, 34],
    [67, 33],
    [82, 52],
    [69, 52],
    [41, 34],
    [98, 52],
  ])
    add('shoal', x, y)
  for (const x of [10, 13, 21, 24, 39, 42, 50, 53, 71, 84]) add('bush', x, 55)
  for (const x of [10, 22, 39, 50, 61, 78]) {
    for (let i = 0; i < 4; i++) add('rail', x + i, 59)
  }
  for (const [x, y] of [
    [64, 18],
    [81, 18],
    [95, 23],
    [46, 32],
    [40, 56],
    [68, 57],
    [17, 58],
    [6, 47],
  ])
    add('sign', x, y)
  for (const [x, y] of [
    [13, 52],
    [21, 53],
    [69, 55],
    [81, 55],
    [40, 53],
    [52, 54],
    [56, 29],
    [90, 13],
    [102, 13],
    [91, 30],
    [101, 28],
    [88, 22],
    [72, 9],
    [80, 9],
  ])
    add('pine', x, y)
  const occupied = new Set<string>()
  for (const t of all) {
    const [a, b] = footprint(t)
    for (let i = -a; i <= a; i++) for (let j = -b; j <= 0; j++) occupied.add(key(t.x + i, t.y + j))
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (ground(x, y) !== 'grass' || occupied.has(key(x, y))) continue
      const edge = x < 3 || x >= width - 3 || y < 3 || y >= height - 3
      const woods =
        x < 8 ||
        (x > 53 && x < 64) ||
        x > 103 ||
        (y <= 8 && x < 27) ||
        (y < 7 && x > 35) ||
        (y >= 26 && x < 29) ||
        y > 59 ||
        (y >= 49 && (x < 11 || (x > 22 && x < 40) || (x > 52 && x < 70) || x > 81)) ||
        (y > 19 && y < 25 && x > 82 && x < 93) ||
        (x > 63 && x < 70 && y > 28)
      if (!edge && !woods) continue
      if (
        (!edge && hash(x, y) > 0.24) ||
        (x >= 41 && x <= 47 && y <= 7) ||
        (x >= 14 && x <= 18 && y >= 26 && y < 45)
      )
        continue
      const n = hash(y, x, 2)
      add(
        edge || n < 0.65
          ? hash(x, y, 5) < (x >= 55 && y > 45 ? 0.13 : 0.55)
            ? 'oak'
            : 'pine'
          : n < 0.76
            ? 'rock'
            : n < 0.85
              ? 'bush'
              : n < 0.92
                ? 'mushroom'
                : 'apple',
        x,
        y,
      )
    }
  return all
}
const exterior = outdoors()
const house = [
  thing('exit', 8, 11),
  thing('bed', 13, 4),
  thing('stove', 3, 3),
  thing('bench', 8, 3),
  thing('table', 6, 7),
  thing('chest', 1, 6),
]
const caves = Array.from({ length: 5 }, (_, i) => {
  const list = [thing('exit', 12, 16), thing('ladder', 12, 2), thing('chest', 19, 5)]
  for (let y = 3; y < 16; y++)
    for (let x = 3; x < 22; x++) {
      if (x === 12 || Math.abs(x - 19) + Math.abs(y - 5) <= 1 || (x > 9 && x < 15 && y > 12)) continue
      const ridge = [
        y === 7,
        x === 7 || x === 17,
        x === y + 3,
        Math.abs(12 - x) === 7 || y === 11,
        Math.floor(Math.hypot(x - 12, y - 9)) === 5,
      ][i]
      if (hash(x, y, i) > (ridge ? 0.68 : 0.094)) continue
      if (list.some((t) => Math.hypot(t.x - x, t.y - y) <= 1) && !ridge) continue
      list.push(thing(hash(x, y, i + 5) < 0.28 + i * 0.05 ? 'ore' : 'rock', x, y, i))
    }
  for (const t of list) t.id = 'f' + (i + 1) + '-' + t.id
  return list
})
export function landscape(w: World, weeds: number) {
  const base = w.room === 6 ? house : w.room ? caves[w.room - 1] : exterior
  const list = base.filter((t) => !w.depletion[t.id])
  if (!w.room) {
    if (w.stats.letters >= 4 || (w.stats.letters === 3 && w.stats.errand))
      list.push(thing('mirror', 79, 55))
    for (const [k, m] of Object.entries(w.machines)) list.push(thing(m, ...point(k)))
    for (let i = 0; i < weeds * 2; i++)
      list.push(thing('weed', 12 + (i % 5) + (i >= 10 ? 8 : 0), 18 + Math.floor((i % 10) / 5) * 2))
  }
  return list
}
export const locals: XY[] = [
  [77, 15],
  [76, 55],
  [95, 30],
  [47, 56],
]
export function townsfolk(w: World) {
  if (w.room) return []
  const shift = w.time < 720 ? 0 : w.time < 1050 ? 1 : 2
  const paths: XY[][] = [
    [
      [38, 16],
      [41, 19],
      [38, 15],
    ],
    [
      [48, 16],
      [46, 18],
      [51, 16],
    ],
    [
      [37, 16],
      [38, 24],
      [42, 33],
    ],
    [
      [45, 8],
      [46, 14],
      [47, 25],
    ],
  ]
  if (w.completedDay === w.day)
    return [39, 40, 46, 47, 41, 45, 48, 49].map((x, i) => thing('villager', x, i > 5 ? 33 : 32, i))
  const village = paths.map((p, i) => thing('villager', ...p[shift], i))
  const guests = locals.map(([x, y], i) => thing('villager', x, y, i + 4))
  if (w.chapter === 7 && w.stats.passenger) guests[1] = thing('villager', 45, 32, 5)
  if ((w.chapter === 1 && w.stats.introductions === 4) || w.chapter === 2)
    village[2] = thing('villager', 50, 33, 2)
  if (w.chapter === 6 && w.stats.lamp >= 3) village[3] = thing('villager', 45, 32, 3)
  if (w.chapter === 8 && w.stats.parcel && w.stats.errand) {
    const route = deliveryFor(w)
    if (!route.dock) guests[0] = thing('villager', 45, 32, 4)
    else if (route.author === 0) guests[0] = thing('villager', ...route.tile, 4)
  }
  return [...village, ...guests]
}
export function animals(w: World, perks: string[]) {
  if (w.room) return []
  const list: Thing[] = []
  for (let i = 0; i < w.hens; i++) list.push(thing('hen', 22 + i * 0.78, 15, i))
  for (let i = 0; i < w.cows; i++) list.push(thing('cow', 22 + i * 1.25, 16, i))
  if (perks.includes('cat')) list.push(thing('cat', 11, 16))
  return list
}
export function footprint(t: Thing) {
  switch (t.kind) {
    case 'school':
    case 'post':
    case 'guild':
    case 'apiary':
    case 'observatory':
    case 'house':
    case 'market':
    case 'barn':
    case 'bakery':
      return [2, 3]
    case 'mill':
    case 'mine':
      return [2, 2]
    case 'stove':
    case 'bed':
      return [1, 1]
    case 'bench':
      return [2, 1]
    case 'table':
    case 'kiosk':
    case 'lighthouse':
    case 'lanternTree':
    case 'beacon':
      return [1, 1]
    default:
      return [0, 0]
  }
}
const masks = new Map<number, Uint8Array>()
function floorMask(room: number, w: number, h: number) {
  if (!masks.has(room)) {
    const mask = new Uint8Array(w * h),
      rim = room ? 2 : 1
    for (let y = rim; y < h - rim; y++)
      for (let x = rim; x < w - rim; x++) if (ground(x, y, room) !== 'water') mask[x + y * w] = 1
    masks.set(room, mask)
  }
  return masks.get(room)!.slice()
}
export class Grid {
  width: number
  height: number
  private floor
  private prev
  private queue
  constructor(
    public room: number,
    public list: Thing[],
  ) {
    ;[this.width, this.height] = grid(room)
    this.floor = floorMask(room, this.width, this.height)
    this.prev = new Int16Array(this.floor.length)
    this.queue = new Int16Array(this.floor.length)
    for (const t of list) {
      if (t.kind === 'weed' || t.kind === 'mushroom') continue
      const [a, b] = footprint(t)
      for (let dx = -a; dx <= a; dx++)
        for (let dy = -b; dy <= 0; dy++) this.floor[t.x + dx + (t.y + dy) * this.width] = 0
    }
  }
  open(x: number, y: number) {
    return x >= 0 && x < this.width && !!this.floor[x + y * this.width]
  }
  // A full flood once per perception keeps every advertised target reachable,
  // even on old saves with machines blocking a path.
  reachableFrom(start: XY) {
    this.search(start)
    const reached = this.prev.slice()
    return ([x, y]: XY, exact = false) => {
      const radius = exact ? 0 : 1
      for (let dx = -radius; dx <= radius; dx++)
        for (let dy = -radius; dy <= radius; dy++)
          if (x + dx >= 0 && x + dx < this.width && reached[x + dx + (y + dy) * this.width] >= 0)
            return true
      return false
    }
  }
  route(start: XY, target: XY, range: number) {
    return this.search(start, target, range)
  }
  private search(start: XY, target?: XY, range = 0) {
    const { prev, queue, width, floor } = this
    prev.fill(-1)
    if (start[0] >= width || start[1] >= this.height) return null
    const root = start[0] + start[1] * width
    prev[root] = queue[0] = root
    let tail = 1
    const offsets = [width, 1, -width, -1]
    for (let i = 0; i < tail; i++) {
      let at = queue[i]
      if (
        target &&
        ((at % width) - target[0]) ** 2 + (Math.floor(at / width) - target[1]) ** 2 <= range * range
      ) {
        const steps: XY[] = []
        while (at !== root) {
          steps.push([at % width, Math.floor(at / width)])
          at = prev[at]
        }
        return steps.reverse()
      }
      for (const d of offsets) {
        const id = at + d
        if (floor[id] && prev[id] === -1) {
          prev[id] = at
          queue[tail++] = id
        }
      }
    }
    return null
  }
}
