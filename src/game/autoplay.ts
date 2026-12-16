import { chapters, chapterReady, deliveryFor, correspondents, fragments, floorScenes } from './story'
import type { Farm } from '../farm'
import { livingJob } from './agency'
import { approved, choice, quote } from './village'
import { borderName, GARDEN_COST, roadside, shareSurplus, tend } from './garden'
import { betweenTrips, sighting } from './wildlife'
import {
  Grid,
  landscape,
  townsfolk,
  crossing,
  docks,
  locals,
  type XY,
  type Thing,
  type Kind,
} from './map'
import {
  practice,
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
  waiting?: boolean
  label: string
  boat?: boolean
  bird?: ReturnType<typeof sighting>
  harvest?: number
  line?: string
  contact?: string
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
    const walk = route.length * (w.perks.includes('Boots') ? 340 : 420)
    // Each outing has time to prepare, look around and work. Travel and
    // ambient animation run at their own natural cadence.
    const work = 94_000 + ((this.f.turn * 13 + icon * 7) % 41) * 1000
    return {
      tile,
      label,
      icon,
      finish,
      route,
      walk,
      tool,
      duration: walk + work,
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
  private gather(kinds: Kind[], purpose?: string) {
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
      purpose ?? label,
      id,
      () => {
        const qty =
          (id === 10 ? 3 : id === 12 ? 1 : 2) * (w.perks.includes('Steel tools') ? 2 : 1) +
          (id === 12 && closeFriends(w, 3) ? 1 : 0)
        gain(w, id, qty)
        practice(this.f, 1)
        w.depletion[t.id] = w.day + (id === 10 ? 3 : 1)
        if (w.room) {
          count(w, 'dug' + w.room)
          count(w, 'excavated')
        }
        this.grid = undefined
        return 'Gathered ' + qty + ' ' + items[id].toLowerCase() + '.'
      },
      id === 10 ? 4 : id === 11 || id === 12 ? 5 : 0,
      path,
    )
  }
  private garden(mode?: 'sow' | 'water' | 'pick'): Job | undefined {
    const w = this.w,
      f = this.f
    const beds = Object.entries(w.plots)
    const dist = (id: string) => {
      const [x, y] = point(id)
      return Math.hypot(w.x - x, w.y - y)
    }
    beds.sort(([a], [b]) => dist(a) - dist(b))
    const empty = beds.find(([, p]) => p.crop < 0)
    // Give the oldest beds first claim on the morning. A pure nearest-first
    // routine works the same few carrots forever and never visits the east field.
    const ripe = beds.filter(([, p]) => ready(p))
    const harvest =
      w.day === 1 ? ripe[0] : ripe.sort(([, a], [, b]) => (a.tended ?? 0) - (b.tended ?? 0))[0]
    const dry = beds.find(([, p]) => p.crop >= 0 && !ready(p) && !p.wet)
    if ((!mode || mode === 'sow') && empty && w.seeds.some(Boolean)) {
      const [id, p] = empty
      const rotation = [3, 0, 2, 1, 3, 4, 0, 2]
      const pending = [3, 0, 1, 2, 4].find((i) => {
        const needed = this.reserve(i + 5) - w.bag[i + 5]
        return needed > 0 && w.seeds[i] > 0 && beds.filter(([, q]) => q.crop === i).length < needed
      })
      const wanted = pending ?? rotation[(w.stats.plant || 0) % rotation.length]
      const seed = w.seeds[wanted] ? wanted : w.seeds.findIndex(Boolean)
      return this.job(
        point(id),
        'Planting ' + crops[seed].name.toLowerCase() + ' seeds',
        18,
        () => {
          w.seed = seed
          w.seeds[seed]--
          p.tended = w.day
          p.crop = seed
          p.age = 0
          count(w, 'plant')
          practice(f, 0)
          if (weather(w.day) === 'Rain') p.wet = true
          return 'Planted ' + crops[seed].name.toLowerCase() + ' seeds.'
        },
        3,
      )
    }
    if (
      dry &&
      (mode === 'water' || (!mode && (!harvest || dist(dry[0]) <= 1.5 || shift(w) % 4 === 3)))
    ) {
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
          practice(f, 0)
          return 'Watered ' + total + (total === 1 ? ' plot.' : ' plots.')
        },
        2,
      )
    }
    if (harvest && (!mode || mode === 'pick')) {
      const [id, p] = harvest,
        crop = p.crop
      const basket = this.job(
        point(id),
        'Harvesting ' + fields[crop],
        5 + crop,
        () => {
          const qty =
            (1 + Number(seasonsOf(w.day) === crops[crop].season) + Number(w.skills[0] >= 100)) *
            (f.upgrades.includes('hen') ? 2 : 1)
          gain(w, 5 + crop, qty)
          count(w, 'harvest')
          practice(f, 0)
          p.age = 0
          p.crop = -1
          p.wet = false
          return 'Harvested ' + qty + ' ' + items[5 + crop].toLowerCase() + '.'
        },
        1,
      )
      basket.harvest = crop
      return basket
    }
    if (mode) return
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
  }
  private fish(purpose?: string) {
    const w = this.w
    const id = w.time >= 1080 || weather(w.day) === 'Rain' ? 26 : 13
    const spot: XY = w.x > 36 ? [46, 38] : w.x < 12 ? [16, 34] : [30, 20]
    return this.job(
      spot,
      purpose ?? 'Fishing for ' + items[id].toLowerCase(),
      id,
      () => {
        gain(w, id, closeFriends(w, 2) ? 2 : 1)
        count(w, 'fish')
        if (w.chapter === 2) count(w, 'crewCatch')
        practice(this.f, 2)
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
      const feed = w.bag[8] > this.reserve(8) ? 8 : w.bag[5] > this.reserve(5) ? 5 : 0
      if (feed) w.bag[feed]--
      else if (f.coins >= 5) f.coins -= 5
      w.fed = w.pet = w.collected = w.day
      count(w, 'feed')
      const eggs = w.hens + 1 + Number(f.upgrades.includes('hen'))
      gain(w, 15, eggs)
      gain(w, 25, w.cows)
      practice(f, 0)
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
  private greet(i: number) {
    const w = this.w
    this.f.friendship++
    if (!w.talked[i]) count(w, 'met')
    if (w.talked[i] !== w.day) {
      w.talked[i] = w.day
      w.bonds[i]++
      practice(this.f, 3)
    }
  }
  // Keep supplies promised to a neighbor in the pack through market day.
  private promised(id: number) {
    const w = this.w
    if (w.chapter === 8) return deliveryFor(w).cost.find(([k]) => id === k)?.[1] || 0
    if (w.chapter === 2 && (id === 13 || id === 26)) return 2
    if (w.chapter === 3 && id === 11 && !w.best) return 4
    if (!w.stats.lit && (id === 10 || id === 12)) return id === 10 ? 9 : 3
    if (w.chapter === 4 && !w.stats.packed && [8, 14, 16, 17].includes(id))
      return id === 8 ? 2 : id === 14 ? 3 : 1
    if (w.chapter === 6 && id === 14) return 3
    return 0
  }
  private reserve(id: number) {
    const w = this.w
    const stock =
      id === 6 && !w.perks.includes('Boots')
        ? 3
        : id === 30
          ? 3
          : id === 8
            ? 4
            : id === 14
              ? 3
              : id === 7 && !w.perks.includes('Apiary')
                ? 3
                : 0
    return Math.max(this.promised(id), w.chapter === 8 ? stock : 0)
  }
  private visit(i: number) {
    const w = this.w,
      p = people[i],
      t = townsfolk(w)[i]
    const [id, n] = p.orders[w.requests[i] % 3]
    const deliver = w.bag[id] >= n + this.reserve(id)
    const gift = [p.likes, 15, 6, 5, 13, 16, 14].find((k) => w.bag[k] > this.reserve(k) + 1)
    const label = deliver
      ? 'Filling ' + p.name + '’s order'
      : gift
        ? 'Sharing ' + items[gift].toLowerCase() + ' with ' + p.name
        : 'Visiting ' + p.name
    const job = this.job([t.x, t.y], label, deliver ? id : (gift ?? p.likes), () => {
      this.greet(i)
      if (deliver) {
        w.bag[id] -= n
        w.requests[i]++
        w.bonds[i] += 3
        count(w, 'order')
        const gold = prices[id] * n + 45
        this.f.coins += gold
        practice(this.f, 3)
        return (
          'Delivered ' + n + ' ' + items[id].toLowerCase() + ' to ' + p.name + ' for ' + gold + ' coins.'
        )
      }
      if (gift) {
        w.bag[gift]--
        w.given[i] = w.day
        count(w, 'gift')
        w.bonds[i] += gift === p.likes ? 4 : 2
        return 'Gave ' + p.name + ' ' + items[gift].toLowerCase() + '.'
      }
      const answer = this.f.village?.plan?.beats[1]
      return answer?.actor === p.name
        ? quote(answer)
        : p.name + ' · “' + p.lines[(w.day + i) % p.lines.length] + '”'
    })
    job.line = p.name + ' · “' + p.lines[(w.day + i) % p.lines.length] + '”'
    return job
  }

  private market() {
    const w = this.w,
      f = this.f
    return this.job([40, 14], 'Trading at Bramble Market', 5, () => {
      w.stats.market = w.day
      let total = 0,
        sold = 0
      for (const id of [6, 5, 8, 7, 9, 13, 15, 25, 11, 10, 14, 26, 27, 16, 12, 30, 32, 17, 34, 33]) {
        const keep = Math.max(
          this.reserve(id),
          id === 10 || id === 11 ? 20 : id === 12 ? 10 : id === 8 ? 7 : id === 5 ? 8 : 5,
        )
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
      if (!w.seeds.some(Boolean) && !Object.values(w.plots).some((p) => p.crop >= 0)) {
        w.seeds[0] += 4
        return 'Bea lent Pip a packet of carrot seeds.'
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
        u.cost.every(([id, n]) => w.bag[id] - n >= this.promised(id)) &&
        (w.stats.lit ||
          !u.cost.some(([id, n]) => [10, 12].includes(id) && w.bag[id] - n < (id === 12 ? 3 : 9))),
    )
    if (project)
      return this.job([51, 24], 'Building ' + project.name.toLowerCase(), 3, () => {
        w.stats.mill = w.day
        pay(w, project.cost)
        f.coins -= project.gold
        w.perks.push(project.name)
        record(w, 'Built ' + project.name + '.')
        return 'Built ' + project.name + ' at Windfall Mill.'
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
        w.best
          ? missing
            ? 'Searching mine floor ' + floor
            : 'Digging for sun crystals'
          : 'Repairing the mine entrance',
        3,
        () => {
          if (!w.best) {
            pay(w, mineCost)
            record(w, 'Repaired the entrance to Starlit Mine.')
          }
          w.stats.excavated = 0
          w.best = Math.max(floor, w.best)
          this.enter(floor, 12, 14)
          return 'Entered Starlit Mine · Floor ' + floor + '.'
        },
      )
    }
    const floor = w.room
    const firstLook = !w.stats['chest' + floor] && !w.stats['seal' + floor]
    if (firstLook && w.chapter === 3 && (w.stats.excavated || 0) >= 2) {
      const [action, line, icon] = floorScenes[floor - 1]
      return this.scene([12, 2], action, icon, line, () => {
        w.stats['seal' + floor] = 1
        practice(this.f, 1)
      })
    }
    if ((w.stats.excavated || 0) < 3) {
      const ore = w.stats['chest' + floor]
        ? (this.gather(['ore']) ?? this.gather(['rock']))
        : this.gather(
            ['ore', 'rock'],
            w.stats['seal' + floor] ? 'Freeing the strongbox' : 'Clearing the fall on floor ' + floor,
          )
      if (ore) return ore
    }
    if (!w.stats['chest' + floor] && (w.stats['dug' + floor] || 0) >= 3) {
      return this.scene(
        [19, 5],
        'Recovering fragment ' + floor + ' of 5',
        31,
        fragments[floor - 1],
        () => {
          count(w, 'chest' + floor)
          gain(w, 31)
          gain(w, 12)
          this.f.coins += 25
        },
      )
    }
    return this.job([12, 16], 'Returning from the mine', 12, () => {
      w.stats.trip = w.day
      if (w.chapter === 3 && !(w.stats.item31 >= 5)) this.finishDay()
      this.enter(0, 44, 7)
      return 'Returned to Crystal Ridge.'
    })
  }
  // A story beat commits only on arrival. All intermediate decisions are
  // derived from the save so a reload can never skip an exchange.
  private scene(tile: XY, label: string, icon: number, line: string, effect: () => void) {
    const job = this.job(tile, label, icon, () => {
      effect()
      const answer = this.f.village?.plan?.beats[1]
      const text = answer && line.startsWith(answer.actor + ' ·') ? quote(answer) : line
      record(this.w, text)
      return text
    })
    job.line = line
    return job
  }
  private finishDay() {
    this.w.stats.home = this.w.day
    this.w.time = Math.max(this.w.time, 1120)
  }
  private sail(from: number, to: number, name: string, arrive: () => void) {
    const w = this.w,
      [x, y] = docks[from]
    if (w.x !== x || w.y !== y)
      return this.job(
        [x, y],
        from ? 'Boarding the ferry home' : 'Boarding for ' + name,
        19,
        () => {
          return 'Ollie untied the ferry at the pier.'
        },
        0,
        this.map.route([w.x, w.y], [x, y], 0) ?? undefined,
      )
    const path = crossing(from, to)
    const job = this.job(
      docks[to],
      'Sailing to ' + name,
      19,
      () => {
        arrive()
        count(w, 'crossings')
        return 'Moored at ' + name + '.'
      },
      0,
      path,
    )
    job.boat = true
    job.walk = path.length * 980
    job.duration = job.walk + 5000
    return job
  }
  private festival() {
    const w = this.w
    return this.scene(
      [43, 31],
      'Ringing the ferry bell',
      29,
      w.stats.festival
        ? 'The long table stretches from the beacon to the pier.'
        : 'Iona · “Scoot over, Ollie. You’ve been keeping that seat warm long enough.”',
      () => {
        count(w, 'festival')
        w.completedDay = w.day
        w.time = Math.max(w.time, 1190)
      },
    )
  }
  private voyage() {
    const w = this.w,
      s = w.stats,
      route = deliveryFor(w)
    if (s.returnDock) {
      return this.sail(s.returnDock, 0, 'Lantern Landing', () => {
        s.returnDock = 0
        this.finishDay()
      })
    }
    if (w.chapter === 7) {
      if (!s.outbound)
        return this.sail(0, 2, 'Fir Hollow', () => {
          s.outbound = 1
        })
      if (!s.passenger)
        return this.scene(
          locals[1],
          'Inviting Iona aboard',
          16,
          'Iona · “I made two pies. One for the table and one for the trip.”',
          () => {
            s.passenger = 1
            w.time = Math.max(w.time, 1030)
          },
        )
      if (!s.homecoming)
        return this.sail(2, 0, 'Lantern Landing', () => {
          s.homecoming = 1
          w.time = Math.max(w.time, 1110)
        })
      return this.festival()
    }
    if (!s.parcel) {
      return this.job([40, 14], 'Packing for ' + route.destination, 19, () => {
        pay(w, route.cost)
        s.parcel = 1
        return 'Packed “' + route.name + '” at Bramble Market.'
      })
    }
    if (route.dock && !s.arrived)
      return this.sail(0, route.dock, route.dock === 2 ? 'Fir Hollow' : route.destination, () => {
        s.arrived = 1
      })
    if (!s.errand)
      return this.scene(route.via, route.errand, 19, route.clue, () => {
        s.errand = 1
        if (!route.dock) w.time = Math.max(w.time, 1100)
      })
    const contact = correspondents[route.author]
    return this.scene(
      route.tile,
      route.action,
      route.cost[0][0],
      contact.name + ' · “' + route.reply + '”',
      () => {
        this.f.coins += route.gold
        practice(this.f, 3)
        count(w, 'shipments')
        count(w, 'letters')
        count(w, 'mail' + route.author)
        s.parcel = s.arrived = s.errand = 0
        s.sailed = w.day
        s.nextTrip = w.day + (s.letters >= 7 ? 7 : 3)
        if (route.dock) s.returnDock = route.dock
        else {
          count(w, 'festival')
          w.completedDay = w.day
          w.time = Math.max(1190, w.time)
        }
      },
    )
  }
  private story(): Job | undefined {
    const w = this.w,
      s = w.stats
    switch (w.chapter) {
      case 0:
        if (s.harvest >= 3 && s.plant >= 2 && s.water >= 2)
          return this.scene(
            [19, 15],
            'Trying Gran’s key at the well',
            19,
            'Click. Gran’s old mailbag tag! Bea at the market will know this little bird.',
            () => {
              s.tin = 1
            },
          )
        break
      case 1: {
        const n = s.introductions || 0
        const lead = [
          [
            0,
            'Showing Bea the starling tag',
            'Bea · “Gran wore that on her rounds. Maple packed her supper every night.”',
          ],
          [
            1,
            'Asking Maple about the night post',
            'Maple · “Last time I wrapped two buns. One was for Finch, up on the ridge.”',
          ],
          [
            3,
            'Following the trail to Finch',
            'Finch · “I remember the storm. Ask Ollie to show you the log.”',
          ],
          [
            2,
            'Finding Ollie by the river',
            'Ollie · “Still got it here. Help me carry these things down to the jetty.”',
          ],
        ] as const
        if (n < lead.length) {
          const [id, action, line] = lead[n],
            npc = townsfolk(w)[id]
          return this.scene([npc.x, npc.y], action, 19, line, () => {
            this.greet(id)
            count(w, 'introductions')
          })
        }
        if (s.sale >= 3)
          return this.scene(
            [51, 32],
            'Reading the ferry log',
            19,
            'Ollie · “The night post stopped when the lens cracked. Think we could mend the jetty?”',
            () => {
              s.manifest = 1
              this.finishDay()
            },
          )
        break
      }
      case 2:
        if (!s.planks && w.bag[10] >= 8)
          return this.scene(
            [48, 37],
            'Mending the old jetty',
            10,
            'The new boards hold. Under the last one is a folded slip of paper.',
            () => {
              w.bag[10] -= 8
              s.planks = 1
            },
          )
        if (s.planks && s.crewCatch >= 2 && w.bag[13] + w.bag[26] >= 2)
          return this.scene(
            [51, 32],
            'Serving the crew lunch',
            13,
            'Ollie · “Finch’s dad took the broken lens up to the mine. Five pieces, all safe.”',
            () => {
              for (let i = 0; i < 2; i++) w.bag[w.bag[13] ? 13 : 26]--
              s.crew = 1
              this.finishDay()
            },
          )
        break
      case 3:
        if (s.item31 >= 5) {
          const t = townsfolk(w)[3]
          return this.scene(
            [t.x, t.y],
            'Tracing the shards with Finch',
            31,
            'Finch · “It’s a chart! See the stamp? Take it to Suri at Tidepool Bay.”',
            () => {
              s.tracing = 1
              this.finishDay()
            },
          )
        }
        return this.mine()
      case 4:
        if (!s.packed) break
        if (!s.glass)
          return this.scene(
            locals[2],
            'Showing Suri the tracing',
            31,
            'Suri · “Five pieces and six points. Take that supper up the hill and look south.”',
            () => {
              s.glass = 1
              w.time = Math.max(w.time, 1080)
            },
          )
        if (!s.chart)
          return this.scene(
            [96, 11],
            'Stargazing over supper',
            16,
            'A light winks below the horizon. Three flashes, a pause, then three more.',
            () => {
              s.chart = 1
              w.time = Math.max(w.time, 1110)
            },
          )
        return this.scene(
          locals[2],
          'Collecting the mended lens',
          31,
          'Suri · “Take the coast road tomorrow. I’ll keep the furnace going until you’re home.”',
          () => {
            s.lens = 1
            this.finishDay()
          },
        )
      case 5:
        if (!s.wax)
          return this.scene(
            [17, 55],
            'Collecting wax at Honeymead',
            30,
            'Pip buffs the rim with warm beeswax. Now even the sea spray will roll off.',
            () => {
              s.wax = 1
              gain(w, 30)
            },
          )
        if (!s.code)
          return this.scene(
            locals[3],
            'Borrowing the signal book',
            19,
            'Kit · “Iona’s marked a page with a pressed flower. Here, take the whole book.”',
            () => {
              s.code = 1
              w.time = Math.max(w.time, 1090)
            },
          )
        return this.scene(
          locals[1],
          'Decoding the flashes with Iona',
          29,
          'Iona · “It means there’s room at the table. Gran would answer with three garden lights.”',
          () => {
            s.signal = 1
            this.finishDay()
          },
        )
      case 6:
        if (!(s.lamp >= 3)) break
        if (!s.fitted && has(w, lensCost))
          return this.scene(
            [43, 31],
            'Setting the lens in the lantern',
            31,
            'Finch · “One crystal for each lamp. Now let’s see if she answers.”',
            () => {
              pay(w, lensCost)
              s.fitted = 1
              w.time = Math.max(w.time, 1110)
            },
          )
        if (s.fitted)
          return this.scene(
            [43, 31],
            'Sending three flashes south',
            29,
            'Out in the dark, a pinprick of gold appears. Then another. Then a third.',
            () => {
              s.lit = 1
              this.finishDay()
            },
          )
        break
    }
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
        w.stats[kitchen ? 'cooked' : 'crafted'] = w.day
        pay(w, r.cost)
        const qty = kitchen && w.perks.includes('Star press') ? 2 : 1
        gain(w, id, qty)
        practice(this.f, 3)
        count(w, kitchen ? 'cook' : 'build')
        return 'Made ' + qty + ' ' + items[id].toLowerCase() + ' at the ' + r.place.toLowerCase() + '.'
      },
    )
  }
  private cottage() {
    const w = this.w
    if (w.chapter === 4 && !w.stats.packed) {
      if (w.bag[16] && w.bag[17])
        return this.scene(
          [6, 7],
          'Packing supper for Starwatch',
          17,
          'A loaf, a jar of jam and two spoons go into Gran’s old satchel.',
          () => {
            w.bag[16]--
            w.bag[17]--
            w.stats.packed = 1
          },
        )
      if (!w.bag[16] && w.bag[8] >= 2) return this.make(16)!
      if (!w.bag[17] && w.bag[14] >= 3) return this.make(17)!
    }
    if (w.stats.cooked !== w.day) {
      for (const id of [34, 27, 17, 16].sort(
        (a, b) => Number(this.reserve(b) > w.bag[b]) - Number(this.reserve(a) > w.bag[a]),
      )) {
        if (w.bag[id] >= 4 && w.stats.cook >= 3) continue
        if (recipes.find((r) => r.id === id)!.cost.some(([k, n]) => w.bag[k] - n < this.promised(k)))
          continue
        const recipe = this.make(id)
        if (recipe) return recipe
      }
    }
    if (w.stats.crafted !== w.day) {
      const craft =
        w.chapter === 6 && (w.stats.lamp || 0) + w.bag[29] < 3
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
  private home() {
    return this.job([13, 15], 'Heading home for supper', 16, () => {
      this.enter(6, 8, 9)
      this.w.time = Math.max(this.w.time, 1180)
      return 'Arrived home at Starling Farm.'
    })
  }
  private adoption() {
    const w = this.w
    const cow = this.f.coins > 350 && w.cows < 2,
      hen = this.f.coins > 200 && w.hens < 4
    if (cow || hen)
      return this.job([23, 15], cow ? 'Welcoming a cow' : 'Welcoming a hen', cow ? 21 : 20, () => {
        this.f.coins -= cow ? 200 : 90
        if (cow) w.cows++
        else w.hens++
        w.stats.adopted = w.day
        return cow ? 'Adopted a cow for Clover Barn.' : 'Adopted a hen for Clover Barn.'
      })
    if (this.f.upgrades.includes('cat') && w.day % 2 === 0)
      return this.job([11, 16], 'Petting the barn cat', 22, () => {
        gain(w, 32)
        w.stats.adopted = w.day
        return 'The barn cat brought home a wild mushroom.'
      })
  }
  private supplies() {
    const w = this.w,
      s = w.stats
    if (w.chapter === 2) {
      if (!s.planks && w.bag[10] < 8)
        return this.gather(['stump', 'oak', 'pine'], 'Cutting boards for the jetty')
      if (!(s.crewCatch >= 2) || w.bag[13] + w.bag[26] < 2)
        return this.fish('Fishing for the ferry crew')
      return
    }
    // Choose local resources before crossing the river. Stop as soon as
    // there is enough for the planned work, including the next workshop job.
    if (w.chapter === 4 && !s.packed && w.bag[14] < 3 && !w.bag[17])
      return this.gather(['bush'], 'Picking berries for Suri’s jam')
    if (w.chapter === 6 && !(s.lamp >= 3)) {
      if (w.bag[10] < 9) return this.gather(['stump', 'oak', 'pine'], 'Cutting wood for the lamps')
      if (w.bag[14] < 3) return this.gather(['bush'], 'Picking berries for lamp oil')
    }
    if (w.chapter === 8) {
      if (has(w, deliveryFor(w).cost) && w.perks.length === upgradesList.length) return
      if (w.bag[32] < this.reserve(32)) return this.gather(['mushroom'], 'Foraging for Kit’s supper')
      if (w.bag[14] < 3 && (w.bag[17] < 2 || !w.perks.includes('Silk line')))
        return this.gather(['bush'], 'Picking berries for jam')
    }
    if (
      w.bag[11] < (w.best ? 12 : 4) &&
      (!w.stats.lit || w.perks.length < upgradesList.length || Object.keys(w.machines).length < 6)
    )
      return this.gather(
        ['rock'],
        w.best ? 'Quarrying stone for the mill' : 'Quarrying stone for the entrance',
      )
    if (
      w.bag[10] < (w.best ? 12 : 6) &&
      (w.perks.length < upgradesList.length || w.bag[10] < this.reserve(10))
    )
      return this.gather(
        ['stump', 'oak', 'pine'],
        w.best ? 'Gathering workshop timber' : 'Cutting supports for the mine',
      )
    if (
      w.bag[13] < 3 &&
      !w.perks.includes('Silk line') &&
      w.chapter >= 3 &&
      weather(w.day) === 'Clear' &&
      w.time < 1080
    )
      return this.fish()
  }
  // Days between big trips still have a purpose. Pip tends the farm,
  // looks in on a neighbor and makes a drawing for the field notebook.
  private villageDay(): Job {
    const w = this.w,
      s = w.stats
    if (s.market !== w.day) return this.market()
    const friend = (w.day + Math.floor(w.day / 7)) % 4
    if (w.talked[friend] !== w.day) return this.visit(friend)
    if (s.sketch === w.day) return this.home()
    const bird = sighting(w.day, w.chapter === 8)
    const job = this.scene(
      bird.tile,
      'Sketching ' + (/^[aeiou]/i.test(bird.name) ? 'an ' : 'a ') + bird.name.toLowerCase(),
      19,
      'Pip’s sketchbook · “' + bird.note + '”',
      () => {
        s.sketch = w.day
        s['bird' + bird.index] = w.day
        count(w, 'sketches')
        this.finishDay()
      },
    )
    job.bird = bird
    return job
  }
  // Expose only actions that can actually run here. Story hand-offs,
  // sleep and travel remain ordered. Each candidate is a real job closure.
  options(): Job[] {
    const w = this.w,
      next = this.routine()
    const jobs = [next]
    const add = (job?: Job) => {
      if (
        job &&
        job.label !== 'Finding a path home' &&
        !jobs.some((j) => choice(j).action === choice(job).action)
      )
        jobs.push(job)
    }
    if (w.room === 6 && next.label.startsWith('Cooking ') && !(w.chapter === 4 && !w.stats.packed)) {
      for (const r of recipes)
        if (
          r.place === 'Kitchen' &&
          w.bag[r.id] < 4 &&
          r.cost.every(([id, n]) => w.bag[id] - n >= this.promised(id))
        )
          add(this.make(r.id))
    }
    if (
      !w.room &&
      !next.boat &&
      w.stats.home !== w.day &&
      !w.stats.parcel &&
      !w.stats.returnDock &&
      !w.stats.outbound
    ) {
      // One unhurried social detour per day. Keep the rest of the day open
      // for the chapter even if Pip always prefers calling on friends.
      if (
        w.collected === w.day &&
        w.stats.callDay !== w.day &&
        w.chapter >= 2 &&
        !next.line &&
        w.time < 1080 &&
        !betweenTrips(w)
      ) {
        const friends = townsfolk(w)
        for (const i of [w.day % 4, (w.day + 1) % 4]) {
          if (w.talked[i] === w.day) continue
          const friend = people[i].name,
            { x, y } = friends[i]
          const job = this.job([x, y], 'Catching up with ' + friend, 19, () => {
            w.stats.callDay = w.day
            this.greet(i)
            return 'Stopped for a chat with ' + friend + '.'
          })
          job.contact = friend
          add(job)
        }
      }
      if (/^(Planting .* seeds|Watering |Harvesting |Refilling )/.test(next.label)) {
        for (const kind of ['sow', 'water', 'pick'] as const) add(this.garden(kind))
      } else if (
        w.chapter >= 3 &&
        choice(next).contact &&
        /^(Filling |Sharing |Visiting )/.test(next.label)
      ) {
        for (let i = 0; i < 4; i++) if (w.talked[i] !== w.day) add(this.visit(i))
      } else if (
        !next.line &&
        w.collected === w.day &&
        w.stats.market !== w.day &&
        !betweenTrips(w) &&
        w.chapter >= 3 &&
        w.chapter !== 5 &&
        w.chapter !== 7 &&
        shift(w) % 3 === 1
      ) {
        if (w.bag[14] < 6) add(this.gather(['bush']))
        if (w.bag[13] + w.bag[26] < 6) add(this.fish())
      }
    }
    return jobs
  }
  plan(): Job {
    const v = this.f.village
    if (!v?.enabled) return this.routine()
    if (!v.plan || v.plan.version === 2) return livingJob(this.f)
    const plan = v.plan
    const job = plan?.turn === this.f.turn && approved(plan, this.options())
    if (!job || !plan)
      return {
        waiting: true,
        label: plan ? 'Waiting for the valley to sync' : 'Pip is thinking',
        tile: [this.w.x, this.w.y],
        route: [],
        walk: 0,
        duration: 30000,
        tool: 0,
        icon: 19,
        finish: () => {
          throw new Error('Waiting for a village decision.')
        },
      }
    job.line = quote(plan.beats[0])
    return job
  }
  private routine(): Job {
    const w = this.w,
      s = w.stats
    if (w.room === 6) return this.cottage()
    if (w.room) return this.mine()!
    if (s.home === w.day) return this.home()
    if (w.completedDay === w.day)
      return this.scene(
        [43, 31],
        'Celebrating Lantern Night',
        29,
        'Tiny boats drift past, each carrying a candle in a nutshell.',
        () => this.finishDay(),
      )
    if (s.returnDock || s.parcel || (w.chapter === 7 && s.outbound)) return this.voyage()
    if (w.chapter === 0) {
      const tin = this.story()
      if (tin) return tin
    }
    if (w.collected !== w.day) {
      if (s.gardenFund >= GARDEN_COST) {
        const beds = s.borders || 0,
          patch = beds % roadside.length
        const flower = seasonsOf(w.day) * 3 + ((Math.floor(beds / roadside.length) + patch) % 3)
        return this.job(
          roadside[patch],
          'Planting ' + borderName(flower).toLowerCase(),
          24,
          () => {
            s.gardenFund -= GARDEN_COST
            count(w, 'borders')
            s['border' + patch] = flower
            const line = borderName(flower) + ' now line the farm path.'
            record(w, line)
            return line
          },
          1,
        )
      }
      const install = this.install()
      if (install) return install
      if (shift(w) < (weather(w.day) === 'Rain' ? 14 : 17)) {
        const bed = this.garden()
        if (bed) return bed
      }
      return this.barn()
    }
    if (s.adopted !== w.day && s.market !== w.day) {
      const adoption = this.adoption()
      if (adoption) return adoption
    }
    if (betweenTrips(w)) return this.villageDay()
    if (w.chapter === 2 || w.chapter === 5)
      return (w.chapter === 2 ? this.supplies() : undefined) ?? this.story() ?? this.home()
    if (s.market !== w.day) {
      if (w.chapter >= 3 && w.chapter !== 7) {
        const local = this.supplies()
        if (local) return local
      }
      return this.market()
    }
    if (w.chapter <= 1) return this.story() ?? this.home()
    if (w.chapter === 7) return this.voyage()
    // On shipping days Pip takes the shortest route to the pier. On days
    // spent sourcing goods there is time for personal visits and repairs.
    if (
      w.chapter === 8 &&
      w.day % 7 === 0 &&
      w.day - w.completedDay >= 7 &&
      !has(w, deliveryFor(w).cost)
    )
      return this.festival()
    const sailing = w.chapter === 8 && has(w, deliveryFor(w).cost)
    const neighbor = [0, 1, 3, 2].find(
      (i) => w.talked[i] !== w.day && (!closeFriends(w, i) || (!sailing && i === w.day % 4)),
    )
    if (neighbor !== undefined) return this.visit(neighbor)
    if (!sailing && s.mill !== w.day && w.perks.length < upgradesList.length) {
      const mill = this.improvements()
      if (mill) return mill
    }
    if (sailing) return this.voyage()
    if (w.chapter < 8) {
      const quest = this.story()
      if (quest) return quest
    }
    if (
      s.trip !== w.day &&
      w.chapter >= 6 &&
      (w.bag[12] < Math.max(this.reserve(12), w.perks.length < 6 ? 6 : 3) ||
        (w.chapter === 8 && w.day % 9 === 0))
    )
      return this.mine() ?? this.home()
    if (w.chapter === 8) {
      const needCarp = w.bag[26] < this.reserve(26) || w.bag[33] < this.reserve(33)
      if (needCarp && w.time < 1080 && weather(w.day) !== 'Rain')
        return this.scene(
          [48, 37],
          'Setting out bait for moon carp',
          4,
          'Ollie · “Wait for the first star. You’ll see their scales before they bite.”',
          () => {
            w.time = 1090
          },
        )
      if (needCarp) return this.fish()
      if (
        w.bag[30] < this.reserve(30) &&
        s.honey !== w.day &&
        (!w.perks.includes('Apiary') || w.bag[30] < this.promised(30))
      )
        return this.job([17, 55], 'Collecting honey for the post', 30, () => {
          s.honey = w.day
          gain(w, 30, 2)
          return 'Collected two jars of honey at Honeymead.'
        })
    }
    return this.home()
  }

  complete(job: Job) {
    if (this.f.village?.enabled && this.f.village.plan?.version === 2) return job.finish()
    const w = this.w,
      day = w.day
    const [x, y] = job.route.at(-1) ?? [w.x, w.y]
    w.x = x
    w.y = y
    w.facing = facing(x, y, ...job.tile)
    if (w.energy < 5) {
      const snack = [16, 15, 14, 5].find((id) => w.bag[id] > this.reserve(id))
      if (snack) w.bag[snack]--
      w.energy = Math.min(maxEnergy(w), w.energy + (snack ? 32 : 10))
    }
    w.energy -= job.tool >= 4 ? 3 : 1
    const savings = this.f.coins
    const picked = job.harvest
    let result = job.finish()
    result += tend(this.f, picked)
    if (day !== w.day) {
      this.f.xp += 2
      if (this.f.last - this.f.progressAt >= 7 * 24 * 3600_000) {
        this.f.progressAt = this.f.last
        result += ' Pip fixed the old gate and tidied the beds.'
      }
    }
    if (w.day === day) {
      count(w, 'shift')
      w.time = Math.min(1439, Math.max(w.time, 420 + shift(w) * 24))
    }
    this.f.crops = w.bag.slice(5, 10).reduce((a, b) => a + b, 0)
    count(w, 'played', job.duration)
    this.f.turn++
    if (chapterReady(w)) {
      const chapter = chapters[w.chapter++]
      this.f.coins += chapter.gold
      this.f.xp += 3
      w.stats.nextTrip = w.day + [0, 2, 3, 4, 3, 2, 3, 4, 2][w.chapter]
      record(w, chapter.ending)
      result += ' Chapter complete · ' + chapter.name + ' (+' + chapter.gold + ' coins, +3 XP).'
    }
    return result + shareSurplus(this.f, savings)
  }
}
