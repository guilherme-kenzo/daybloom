import { key, point, type World } from './state'
export type XY = [number, number]
export type Kind =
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
]
export const grid = (room: number): XY => (room === 0 ? [60, 44] : room === 6 ? [17, 13] : [25, 19])
export const directions: XY[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
]
export function region(w: World) {
  if (w.room === 6) return 'Farmhouse'
  if (w.room > 0) return 'Starlit Mine · ' + w.room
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
  const lake = Math.hypot((x - 17) / 11, (y - 37) / 7)
  if (
    Math.abs(x - river) < 2.45 + Math.sin(y * 0.6) * 0.45 ||
    lake < 1 + 0.05 * Math.sin(x * 0.9) ||
    Math.hypot((x - 51) / 9, (y - 39) / 5) < 1
  )
    return 'water'
  if ((x >= 28 && x <= 35) || (lake < 1.1 && y >= 29)) return 'sand'
  if (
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
  for (let y = 0; y < 44; y++)
    for (let x = 0; x < 60; x++) {
      if (ground(x, y) !== 'grass' || all.some((t) => t.x === x && t.y === y)) continue
      const edge = x < 3 || x > 56 || y < 3 || y > 41
      const woods =
        x < 8 ||
        x > 54 ||
        (y <= 8 && x < 27) ||
        (y < 7 && x > 35) ||
        (y >= 26 && x < 29) ||
        (y >= 34 && x >= 35)
      if (!edge && !woods) continue
      if (
        (!edge && hash(x, y) > 0.24) ||
        (x >= 41 && x <= 47 && y <= 7) ||
        (x >= 14 && x <= 18 && y >= 26)
      )
        continue
      const n = hash(y, x, 2)
      add(
        edge || n < 0.65
          ? hash(x, y, 5) < 0.55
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
    for (const [k, m] of Object.entries(w.machines)) list.push(thing(m, ...point(k)))
    for (let i = 0; i < weeds * 2; i++)
      list.push(thing('weed', 12 + (i % 5) + (i >= 10 ? 8 : 0), 18 + Math.floor((i % 10) / 5) * 2))
  }
  return list
}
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
  if (w.completedDay === w.day) return [39, 40, 46, 47].map((x, i) => thing('villager', x, 32, i))
  return paths.map((p, i) => thing('villager', ...p[shift], i))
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
    case 'beacon':
      return [1, 1]
    default:
      return [0, 0]
  }
}
export class Grid {
  width: number
  height: number
  blocks = new Map<string, Thing>()
  constructor(
    public room: number,
    public list: Thing[],
  ) {
    ;[this.width, this.height] = grid(room)
    for (const t of list) {
      if (t.kind === 'weed' || t.kind === 'mushroom') continue
      const [a, b] = footprint(t)
      for (let dx = -a; dx <= a; dx++)
        for (let dy = -b; dy <= 0; dy++) this.blocks.set(key(t.x + dx, t.y + dy), t)
    }
  }
  open(x: number, y: number) {
    const rim = this.room ? 2 : 1
    return (
      x >= rim &&
      y >= rim &&
      x < this.width - rim &&
      y < this.height - rim &&
      ground(x, y, this.room) !== 'water' &&
      !this.blocks.has(key(x, y))
    )
  }
  route(start: XY, target: XY, range: number) {
    const queue: XY[] = [start],
      prev = new Map<string, XY>()
    prev.set(key(...start), start)
    for (let i = 0; i < queue.length; i++) {
      let [x, y] = queue[i]
      if (Math.hypot(target[0] - x, target[1] - y) <= range) {
        const steps: XY[] = []
        while (x !== start[0] || y !== start[1]) {
          steps.unshift([x, y])
          ;[x, y] = prev.get(key(x, y))!
        }
        return steps
      }
      for (const [dx, dy] of directions) {
        const a = x + dx,
          b = y + dy,
          id = key(a, b)
        if (!prev.has(id) && this.open(a, b)) {
          prev.set(id, [x, y])
          queue.push([a, b])
        }
      }
    }
    return null
  }
}
