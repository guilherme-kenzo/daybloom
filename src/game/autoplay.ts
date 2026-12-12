import type { Farm } from '../farm'
import { Grid, landscape, townsfolk, type XY, type Thing, type Kind } from './map'
import {
  award,
  cargo,
  chapters,
  chapterReady,
  closeFriends,
  count,
  crops,
  gain,
  has,
  items,
  key,
  maxEnergy,
  maxWater,
  nextDay,
  pay,
  people,
  point,
  prices,
  ready,
  recipes,
  record,
  seasonsOf,
  upgradesList,
  weather,
  type World,
} from './state'

// A job has one destination and one outcome. The header follows this exact
// route, while offline catch-up commits the outcome without drawing any frames.
export interface Job {
  label: string
  tile: XY
  route: XY[]
  walk: number
  duration: number
  tool: number
  icon: number
  finish: () => string
}
export const facing = (x: number, y: number, a: number, b: number) =>
  Math.abs(a - x) > Math.abs(b - y) ? (a > x ? 1 : 3) : b > y ? 0 : 2
const fields = ['carrots', 'cabbages', 'strawberries', 'wheat', 'pumpkins']
const mineCost: [[number, number], [number, number]] = [
  [10, 6],
  [11, 4],
]
const lensCost: [[number, number], [number, number]] = [
  [31, 5],
  [12, 3],
]
export const shift = (w: World) => w.stats.shift ?? 0
export class Routine {
  w: World
  private grid?: Grid
  constructor(public f: Farm) {
    this.w = f.world
  }
  get map() {
    return (this.grid ??= new Grid(this.w.room, landscape(this.w, 0)))
  }
  private enter(room: number, x: number, y: number) {
    const w = this.w
    w.room = room
    w.mine = room === 6 ? 0 : room
    w.x = x
    w.y = y
    w.facing = 0
    this.grid = undefined
  }
  private job(tile: XY, label: string, icon: number, finish: () => string, tool = 0, steps?: XY[]): Job {
    const w = this.w
    const route = steps ?? this.map.route([w.x, w.y], tile, 1.45)
    if (!route) {
      // A save from the manual game can contain an enclosed plot. Recover
      // from an obstructed route without giving rewards for unreachable work.
      return {
        tile: [w.x, w.y],
        label: 'Finding a path home',
        icon: 23,
        route: [],
        walk: 0,
        duration: 4500,
        tool: 0,
        finish: () => {
          this.enter(0, 18, 18)
          return 'Found the path back to Starling Farm.'
        },
      }
    }
    const walk = route.length * (w.perks.includes('Boots') ? 200 : 265)
    return {
      tile,
      label,
      icon,
      finish,
      route,
      walk,
      tool,
      duration: walk + (tool === 6 ? 7200 : tool ? 4200 : 6200),
    }
  }
  private nearest(kinds: Kind[]) {
    const w = this.w
    const distance = (t: Thing) => Math.hypot(t.x - w.x, t.y - w.y)
    const options = this.map.list.filter(
      (t) =>
        kinds.includes(t.kind) &&
        t.x > 1 &&
        t.y > 1 &&
        t.x < this.map.width - 2 &&
        t.y < this.map.height - 2,
    )
    options.sort((a, b) => distance(a) - distance(b))
    for (const t of options.slice(0, 15)) {
      const path = this.map.route([w.x, w.y], [t.x, t.y], 1.45)
      if (path) return { t, path }
    }
  }
  private gather(kinds: Kind[]) {
    const found = this.nearest(kinds)
    if (!found) return
    const { t, path } = found,
      w = this.w
    const id =
      t.kind === 'ore'
        ? 12
        : t.kind === 'rock'
          ? 11
          : t.kind === 'bush'
            ? 14
            : t.kind === 'mushroom'
              ? 32
              : 10
    const label = {
      10: 'Gathering timber',
      11: 'Quarrying stone',
      12: 'Mining sun crystals',
      14: 'Picking wild berries',
      32: 'Foraging mushrooms',
    }[id]
    return this.job(
      [t.x, t.y],
      label,
      id,
      () => {
        const qty =
          (id === 10 ? 3 : id === 12 ? 1 : 2) * (w.perks.includes('Steel tools') ? 2 : 1) +
          (id === 12 && closeFriends(w, 3) ? 1 : 0)
        gain(w, id, qty)
        award(this.f, w, 1, 4)
        w.depletion[t.id] = w.day + (id === 10 ? 3 : 1)
        if (w.room) count(w, 'dug' + w.room)
        this.grid = undefined
        return 'Gathered ' + qty + ' ' + items[id].toLowerCase() + '.'
      },
      id === 10 ? 4 : id === 11 || id === 12 ? 5 : 0,
      path,
    )
  }
  private garden(): Job {
    const w = this.w,
      f = this.f
    const beds = Object.entries(w.plots)
    const dist = (id: string) => {
      const [x, y] = point(id)
      return Math.hypot(w.x - x, w.y - y)
    }
    beds.sort(([a], [b]) => dist(a) - dist(b))
    const empty = beds.find(([, p]) => p.crop < 0)
    const harvest = beds.find(([, p]) => ready(p))
    const dry = beds.find(([, p]) => p.crop >= 0 && !ready(p) && !p.wet)
    if (empty && w.seeds.some(Boolean)) {
      const [id, p] = empty
      const rotation = [3, 0, 2, 1, 3, 4, 0, 2]
      const wanted = rotation[(w.stats.plant || 0) % rotation.length]
      const seed = w.seeds[wanted] ? wanted : w.seeds.findIndex(Boolean)
      return this.job(
        point(id),
        'Planting ' + crops[seed].name.toLowerCase() + ' seeds',
        18,
        () => {
          w.seed = seed
          w.seeds[seed]--
          p.crop = seed
          p.age = 0
          count(w, 'plant')
          award(f, w, 0, 1)
          if (weather(w.day) === 'Rain') p.wet = true
          return 'Planted ' + crops[seed].name.toLowerCase() + ' seeds.'
        },
        3,
      )
    }
    if (dry && (!harvest || dist(dry[0]) <= 1.5 || shift(w) % 4 === 3)) {
      if (!w.water)
        return this.job(
          [19, 15],
          'Refilling the watering can',
          1,
          () => {
            w.water = maxWater(w)
            return 'Refilled the watering can at the well.'
          },
          2,
        )
      const tile = point(dry[0])
      return this.job(
        tile,
        'Watering ' + fields[dry[1].crop],
        1,
        () => {
          w.water--
          const radius = w.perks.includes('Copper can') ? 1 : 0
          let total = 0
          for (const [k, q] of beds) {
            const [a, b] = point(k)
            if (
              Math.max(Math.abs(tile[0] - a), Math.abs(tile[1] - b)) <= radius &&
              !q.wet &&
              q.crop >= 0
            ) {
              q.wet = true
              total++
              count(w, 'water')
            }
          }
          award(f, w, 0, 1)
          return 'Watered ' + total + (total === 1 ? ' plot.' : ' plots.')
        },
        2,
      )
    }
    if (harvest) {
      const [id, p] = harvest,
        crop = p.crop
      return this.job(
        point(id),
        'Harvesting ' + fields[crop],
        5 + crop,
        () => {
          const qty =
            (1 + Number(seasonsOf(w.day) === crops[crop].season) + Number(w.skills[0] >= 100)) *
            (f.upgrades.includes('hen') ? 2 : 1)
          gain(w, 5 + crop, qty)
          count(w, 'harvest')
          award(f, w, 0, 4)
          p.age = 0
          p.crop = -1
          p.wet = false
          return 'Harvested ' + qty + ' ' + items[5 + crop].toLowerCase() + '.'
        },
        1,
      )
    }
    if (!beds.length) {
      return this.job(
        [16, 18],
        'Preparing a garden bed',
        0,
        () => {
          w.plots['16,18'] = { age: 0, crop: -1, wet: false }
          return 'Cleared a new bed for the garden.'
        },
        1,
      )
    }
    return this.gather(['bush', 'mushroom', 'stump']) ?? this.fish()
  }
  private fish() {
    const w = this.w
    const id = w.time >= 1080 || weather(w.day) === 'Rain' ? 26 : 13
    const spot: XY = w.x > 36 ? [46, 36] : w.x < 12 ? [16, 34] : [30, 20]
    return this.job(
      spot,
      'Fishing for ' + items[id].toLowerCase(),
      id,
      () => {
        gain(w, id, closeFriends(w, 2) ? 2 : 1)
        count(w, 'fish')
        award(this.f, w, 2, 9)
        const pearl = w.stats.fish % (w.perks.includes('Silk line') ? 2 : 4) === 0
        if (pearl) gain(w, 33)
        return 'Caught ' + items[id].toLowerCase() + (pearl ? ' and found a pearl!' : '.')
      },
      6,
    )
  }
  private barn() {
    const w = this.w,
      f = this.f
    return this.job([24, 14], 'Feeding the barn', w.cows ? 21 : 20, () => {
      if (w.collected === w.day) return 'Gave the animals a brush.'
      const feed = w.bag[8] > 0 ? 8 : w.bag[5] > 0 ? 5 : 0
      if (feed) w.bag[feed]--
      else if (f.coins >= 5) f.coins -= 5
      w.fed = w.pet = w.collected = w.day
      count(w, 'feed')
      const eggs = w.hens + 1 + Number(f.upgrades.includes('hen'))
      gain(w, 15, eggs)
      gain(w, 25, w.cows)
      award(f, w, 0, 6)
      return (
        (feed ? 'Fed the animals' : 'Replenished the hay') +
        ' and collected ' +
        eggs +
        ' eggs' +
        (w.cows ? ' and ' + w.cows + ' milk' : '') +
        '.'
      )
    })
  }
  private visit(i: number) {
    const w = this.w,
      p = people[i],
      t = townsfolk(w)[i]
    const [id, n] = p.orders[w.requests[i] % 3]
    const deliver = w.bag[id] >= n && !(id === 12 && !w.stats.lit) && !(id === 10 && !w.stats.lit)
    return this.job(
      [t.x, t.y],
      (deliver ? 'Delivering to ' : 'Visiting ') + p.name,
      deliver ? id : p.likes,
      () => {
        this.f.friendship++
        if (!w.talked[i]) count(w, 'met')
        if (w.talked[i] !== w.day) {
          w.talked[i] = w.day
          w.bonds[i]++
          award(this.f, w, 3, 3)
        }
        let thanks = ''
        if (deliver) {
          w.bag[id] -= n
          w.requests[i]++
          w.bonds[i] += 3
          count(w, 'order')
          const gold = prices[id] * n + 45
          this.f.coins += gold
          award(this.f, w, 3, 10)
          thanks =
            'Delivered ' +
            n +
            ' ' +
            items[id].toLowerCase() +
            ' to ' +
            p.name +
            ' for ' +
            gold +
            ' coins.'
        }
        const gift = [p.likes, 15, 6, 5, 13, 16, 14].find(
          (k) => w.bag[k] > (w.stats.gift >= 4 ? 4 : 0) && !(k === 12 && !w.stats.lit),
        )
        if (gift && w.given[i] !== w.day) {
          w.bag[gift]--
          w.given[i] = w.day
          count(w, 'gift')
          w.bonds[i] += gift === p.likes ? 4 : 2
          thanks += ' Gave ' + p.name + ' ' + items[gift].toLowerCase() + '.'
        }
        return thanks.trim() || p.name + ' · “' + p.lines[(w.day + i) % p.lines.length] + '”'
      },
    )
  }
  private market() {
    const w = this.w,
      f = this.f
    return this.job([40, 14], 'Trading at Bramble Market', 5, () => {
      let total = 0,
        sold = 0
      for (const id of [6, 5, 8, 7, 9, 13, 15, 25, 11, 10, 14, 26, 27, 16, 12, 30, 32, 17, 34, 33]) {
        const keep = id === 10 || id === 11 ? 20 : id === 12 ? 10 : id === 8 ? 7 : id === 5 ? 8 : 5
        const n = Math.max(
          0,
          w.bag[id] -
            (w.stats.sale >= 3 || sold >= 3
              ? keep
              : Math.min(keep, Math.max(0, w.bag[id] - (3 - sold)))),
        )
        if (!n) continue
        w.bag[id] -= n
        sold += n
        total +=
          Math.floor(
            prices[id] * (f.upgrades.includes('bees') ? 2 : 1) * (w.skills[3] >= 100 ? 1.2 : 1),
          ) * n
      }
      if (sold) {
        f.coins += total
        count(w, 'sale', sold)
      }
      let seeds = 0
      for (const i of [3, 0, 2, 1, 4]) {
        const cost = crops[i].cost
        const qty = Math.max(0, Math.min(6 - w.seeds[i], Math.floor(f.coins / cost)))
        f.coins -= qty * cost
        w.seeds[i] += qty
        seeds += qty
      }
      return (
        (sold ? 'Sold ' + sold + ' goods for ' + total + ' coins.' : 'Checked the market stalls.') +
        (seeds ? ' Bought ' + seeds + ' seeds.' : '')
      )
    })
  }
  private improvements() {
    const w = this.w,
      f = this.f
    const project = upgradesList.find(
      (u) =>
        !w.perks.includes(u.name) &&
        f.coins >= u.gold + 100 &&
        has(w, u.cost) &&
        (w.stats.lit ||
          !u.cost.some(([id, n]) => [10, 12].includes(id) && w.bag[id] - n < (id === 12 ? 3 : 9))),
    )
    if (project)
      return this.job([51, 24], 'Building ' + project.name.toLowerCase(), 3, () => {
        pay(w, project.cost)
        f.coins -= project.gold
        w.perks.push(project.name)
        record(w, 'Built ' + project.name + '.')
        return 'Built ' + project.name + ' at Windfall Mill.'
      })
    return this.job([50, 14], 'Tea with Maple', 16, () => {
      w.energy = Math.min(maxEnergy(w), w.energy + 20)
      if (w.bag[16] < 4 && f.coins >= 30) {
        f.coins -= 30
        gain(w, 16)
      }
      return 'Shared tea and toast with Maple.'
    })
  }
  private mine() {
    const w = this.w
    if (!w.room) {
      if (!w.best && !has(w, mineCost))
        return this.gather(w.bag[11] < 4 ? ['rock'] : ['oak', 'pine', 'stump'])
      const missing = [1, 2, 3, 4, 5].find((i) => !w.stats['chest' + i])
      const floor = missing ? Math.min(w.best + 1, missing) : 1 + (w.day % 5)
      return this.job(
        [44, 6],
        w.best ? 'Exploring Starlit Mine' : 'Repairing the mine entrance',
        3,
        () => {
          if (!w.best) {
            pay(w, mineCost)
            record(w, 'Repaired the entrance to Starlit Mine.')
          }
          w.best = Math.max(floor, w.best)
          this.enter(floor, 12, 14)
          return 'Entered Starlit Mine · Floor ' + floor + '.'
        },
      )
    }
    const floor = w.room
    if (shift(w) < 40) {
      const ore = this.gather(['ore', 'rock'])
      if (ore) return ore
    }
    if (!w.stats['chest' + floor] && (w.stats['dug' + floor] || 0) >= 3) {
      return this.job([19, 5], 'Recovering a star fragment', 31, () => {
        count(w, 'chest' + floor)
        gain(w, 31)
        gain(w, 12)
        this.f.coins += 25
        record(w, 'Recovered the star fragment on floor ' + floor + '.')
        return 'Recovered a star fragment, a sun crystal and 25 coins.'
      })
    }
    return this.job([12, 16], 'Returning from the mine', 12, () => {
      this.enter(0, 44, 7)
      return 'Returned to Crystal Ridge.'
    })
  }
  private beacon() {
    const w = this.w
    if (w.chapter === 6 && w.stats.lamp >= 3 && has(w, lensCost))
      return this.job([43, 31], 'Restoring the ferry beacon', 31, () => {
        pay(w, lensCost)
        count(w, 'lit')
        record(w, 'The beacon is shining again.')
        return 'Reunited the five star fragments and lit the beacon!'
      })
    if (w.chapter >= 7 && (!w.stats.festival || w.day % 7 === 0))
      return this.job([43, 31], 'Ringing the ferry bell', 29, () => {
        count(w, 'festival')
        w.completedDay = w.day
        record(w, 'The village celebrated Lantern Night.')
        return 'Lanterns rose over Silver Run. The ferry sailed again!'
      })
    const route = cargo[(w.stats.shipments || 0) % cargo.length]
    if (w.stats.festival && has(w, route.cost) && w.stats.sailed !== w.day)
      return this.job([43, 31], 'Shipping to ' + route.destination, 9, () => {
        pay(w, route.cost)
        this.f.coins += route.gold
        award(this.f, w, 3, 50)
        count(w, 'shipments')
        w.stats.sailed = w.day
        record(w, 'Sent “' + route.name + '” to ' + route.destination + '.')
        return 'Shipped to ' + route.destination + ' for ' + route.gold + ' coins.'
      })
    return this.fish()
  }
  private make(id: number) {
    const w = this.w,
      r = recipes.find((r) => r.id === id)!
    if (!has(w, r.cost)) return
    const kitchen = r.place === 'Kitchen'
    return this.job(
      kitchen ? [3, 3] : [8, 3],
      (kitchen ? 'Cooking ' : 'Crafting ') + items[id].toLowerCase(),
      id,
      () => {
        pay(w, r.cost)
        const qty = kitchen && w.perks.includes('Star press') ? 2 : 1
        gain(w, id, qty)
        award(this.f, w, 3, 6)
        count(w, kitchen ? 'cook' : 'build')
        return 'Made ' + qty + ' ' + items[id].toLowerCase() + ' at the ' + r.place.toLowerCase() + '.'
      },
    )
  }
  private cottage() {
    const w = this.w
    if (shift(w) === 46) {
      for (const id of [34, 27, 17, 16]) {
        if (w.bag[id] >= 4 && w.stats.cook >= 3) continue
        const recipe = this.make(id)
        if (recipe) return recipe
      }
    }
    if (shift(w) === 47) {
      const craft =
        (w.stats.lamp || 0) + w.bag[29] < 3
          ? this.make(29)
          : w.stats.lit && Object.keys(w.machines).length < 6 && !w.bag[28]
            ? this.make(28)
            : undefined
      if (craft) return craft
    }
    return this.job([13, 4], 'Resting by the fire', 16, () => {
      this.grid = undefined
      nextDay(w)
      w.stats.shift = 0
      return 'Rested at home. A new morning on the farm.'
    })
  }
  private install() {
    const w = this.w
    const id = w.bag[29] ? 29 : w.bag[28] ? 28 : 0
    if (!id) return
    const options: XY[] = [
      [11, 18],
      [25, 18],
      [11, 21],
      [14, 20],
      [22, 20],
      [24, 21],
    ]
    for (let y = 18; y <= 21; y++)
      for (let x = 11; x <= 25; x++) if (x <= 16 || x >= 20) options.push([x, y])
    for (const tile of options) {
      const k = key(...tile)
      if (w.machines[k] || w.plots[k] || !this.map.open(...tile) || k === key(w.x, w.y)) continue
      return this.job(tile, 'Installing a ' + items[id].toLowerCase(), id, () => {
        w.machines[k] = id === 29 ? 'lamp' : 'sprinkler'
        w.bag[id]--
        this.grid = undefined
        w.stats.lamp = Object.values(w.machines).filter((m) => m === 'lamp').length
        return 'Installed a garden ' + items[id].toLowerCase() + '.'
      })
    }
    // A fully cultivated legacy farm may have no grass left.
    const edge = options.find((tile) => w.plots[key(...tile)])
    if (edge)
      return this.job(
        edge,
        'Clearing space for the workshop',
        0,
        () => {
          const bed = w.plots[key(...edge)]
          if (bed.crop >= 0) w.seeds[bed.crop]++
          delete w.plots[key(...edge)]
          return 'Prepared a corner of the garden.'
        },
        1,
      )
  }
  plan(): Job {
    const w = this.w,
      i = shift(w)
    if (w.room === 6) return this.cottage()
    if (w.room) return this.mine()!
    if (i < 18) return this.install() ?? this.garden()
    if (i === 18) return this.barn()
    if (i === 19) {
      const cow = this.f.coins > 350 && w.cows < 2
      const hen = this.f.coins > 200 && w.hens < 4
      if (cow || hen)
        return this.job([23, 15], cow ? 'Welcoming a cow' : 'Welcoming a hen', cow ? 21 : 20, () => {
          this.f.coins -= cow ? 200 : 90
          if (cow) w.cows++
          else w.hens++
          return cow ? 'Adopted a cow for Clover Barn.' : 'Adopted a hen for Clover Barn.'
        })
      if (this.f.upgrades.includes('cat'))
        return this.job([11, 16], 'Petting the barn cat', 22, () => {
          gain(w, 32)
          return 'The barn cat brought home a wild mushroom.'
        })
      return this.garden()
    }
    if (i <= 25) {
      const needs: Kind[][] = [
        ['bush'],
        ['stump', 'apple', 'oak'],
        ['rock'],
        ['oak', 'pine', 'stump'],
        ['rock'],
        w.stats.lit ? ['mushroom'] : ['bush'],
      ]
      return this.gather(needs[i - 20]) ?? this.garden()
    }
    if (i <= 27) return this.fish()
    if (i <= 31) return this.visit([0, 2, 3, 1][i - 28])
    if (i === 32) return this.market()
    if (i === 33) return this.improvements()
    if (i <= 35) return this.gather(i === 34 ? ['rock'] : ['oak', 'pine', 'apple']) ?? this.fish()
    if (i <= 41) return this.mine() ?? this.fish()
    if (i === 42) return this.fish()
    if (i === 43) return this.beacon()
    if (i === 44 && w.completedDay === w.day)
      return this.job(
        [43, 31],
        'Celebrating Lantern Night',
        29,
        () => 'Shared a feast with the whole village.',
      )
    if (i === 44) return this.gather(['bush', 'mushroom']) ?? this.fish()
    return this.job([13, 15], 'Heading home for supper', 16, () => {
      this.enter(6, 8, 9)
      return 'Arrived home at Starling Farm.'
    })
  }
  complete(job: Job) {
    const w = this.w,
      day = w.day
    const [x, y] = job.route.at(-1) ?? [w.x, w.y]
    w.x = x
    w.y = y
    w.facing = facing(x, y, ...job.tile)
    if (w.energy < 5) {
      const snack = [16, 15, 14, 5].find((id) => w.bag[id] > 0)
      if (snack) w.bag[snack]--
      w.energy = Math.min(maxEnergy(w), w.energy + (snack ? 32 : 10))
    }
    w.energy -= job.tool >= 4 ? 3 : 1
    const result = job.finish()
    if (w.day === day) {
      count(w, 'shift')
      w.time = Math.min(1439, Math.max(w.time, 360 + shift(w) * 22))
    }
    this.f.crops = w.bag.slice(5, 10).reduce((a, b) => a + b, 0)
    count(w, 'played', job.duration)
    this.f.turn++
    if (chapterReady(w)) {
      const chapter = chapters[w.chapter++]
      this.f.coins += chapter.gold
      this.f.xp += 40
      record(w, 'Completed “' + chapter.name + '”.')
      return result + ' Chapter complete · ' + chapter.name + ' (+' + chapter.gold + ' coins, +40 XP).'
    }
    return result
  }
}
