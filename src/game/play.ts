import { advance, condition, pace, type Farm } from '../farm'
import {
  Grid,
  arable,
  directions,
  ground,
  landscape,
  region,
  townsfolk,
  type Thing,
  type XY,
} from './map'
import {
  cargo,
  closeFriends,
  award,
  chapterReady,
  chapters,
  count,
  crops,
  gain,
  has,
  items,
  key,
  maxEnergy,
  maxWater,
  newWorld,
  nextDay,
  pay,
  people,
  point,
  prices,
  ready,
  record,
  seasonsOf,
  treats,
  upgradesList,
  weather,
  type Cost,
  type Recipe,
  type Scene,
  type World,
} from './state'

export type Target = { tile: XY; thing?: Thing; exact?: boolean }
export type Popup = { x: number; y: number; text: string; image?: number; at: number }
export function clockText(minutes: number) {
  const h = Math.floor(minutes / 60)
  return (
    (h % 12 || 12) +
    ':' +
    String(Math.floor(minutes % 60)).padStart(2, '0') +
    (h >= 12 && h < 24 ? ' PM' : ' AM')
  )
}
export const req = (cost: Cost, w: World) =>
  cost.map(([id, n]) => items[id] + ' ' + w.bag[id] + '/' + n).join('  ·  ')
const gatherable = ['oak', 'pine', 'apple', 'stump', 'rock', 'ore', 'mushroom', 'bush']
export class Game {
  f: Farm
  w: World
  map!: Grid
  px: number
  py: number
  path: XY[] = []
  keys = new Set<string>()
  pendingUse = false
  target?: Target
  hover?: Target
  selected = 0
  placing = 0
  scene: Scene | null = null
  auto = false
  person = 0
  giftMode = false
  lastSave = 0
  lastFrame = 0
  lastUi = 0
  idleTime = 0
  fishStart = 0
  fishCenter = 0.4
  fishWins = 0
  fishingAt: XY = [0, 0]
  popup: Popup[] = []
  notice = ''
  until = 0
  swing = 0
  lastTool = 0
  impact: XY = [0, 0]
  sound = (_tone: number) => {}
  update = (_save: boolean) => {}
  onChangeScene = () => {}
  constructor(farm: Farm) {
    this.f = structuredClone(farm)
    this.w = this.f.world ??= newWorld()
    this.px = this.w.x
    this.py = this.w.y
    this.rebuild()
    if (!this.map.open(this.px, this.py)) this.teleport(0, 18, 18)
  }
  get energy() {
    return maxEnergy(this.w)
  }
  get villagers() {
    return townsfolk(this.w)
  }
  get moving() {
    return Math.hypot(this.px - this.w.x, this.py - this.w.y) > 0.01
  }
  get title() {
    return region(this.w)
  }
  get fishingWidth() {
    return (this.w.perks.includes('Silk line') ? 0.37 : 0.26) + (closeFriends(this.w, 2) ? 0.08 : 0)
  }
  get fishingPosition() {
    return 0.5 - 0.5 * Math.cos((performance.now() - this.fishStart) * 0.0038)
  }
  get broken() {
    return condition(this.f).broken
  }
  get hour() {
    return clockText(this.w.time)
  }
  get tired() {
    return this.w.energy < 5
  }
  rebuild() {
    this.map = new Grid(this.w.room, landscape(this.w, condition(this.f).weeds))
  }
  resetWalk() {
    this.pendingUse = false
    this.path = []
    this.keys.clear()
    this.target = undefined
  }
  teleport(room: number, x: number, y: number) {
    this.resetWalk()
    this.hover = undefined
    this.w.room = room
    this.w.mine = room < 6 ? room : 0
    this.px = this.w.x = x
    this.py = this.w.y = y
    this.w.facing = 0
    this.auto = false
    this.rebuild()
  }
  show(scene: Scene | null) {
    this.scene = scene
    this.giftMode = false
    if (scene) {
      this.resetWalk()
      this.auto = false
    }
    this.onChangeScene()
    this.update(true)
  }
  ping(text: string, tone = 640) {
    this.notice = text
    this.until = performance.now() + 2700
    if (this.w.sound && tone) this.sound(tone)
    this.update(true)
  }
  fail(s: string) {
    this.ping(s, 190)
    return false
  }
  pop(tile: XY, text: string, image?: number) {
    this.popup.push({ x: tile[0], y: tile[1], text, image, at: performance.now() })
    if (this.w.sound) this.sound(720)
    this.update(true)
  }
  spend(n: number) {
    if (this.w.energy < n) return this.fail('Out of energy. Eat from your pack or rest at home.')
    this.w.energy -= n
    return true
  }
  select(tool: number) {
    this.auto = false
    this.placing = 0
    this.selected = tool
    this.resetWalk()
    this.update(false)
  }
  toggleAuto() {
    if (this.w.room) return this.fail('Step outside to start auto play.')
    if (!pace(this.f))
      return this.fail(
        this.broken
          ? 'Complete a planner task to repair the gate.'
          : 'Resume the farm in your planner first.',
      )
    this.resetWalk()
    this.selected = 0
    this.placing = 0
    this.auto = !this.auto
    this.idleTime = 0
    this.ping(this.auto ? 'Pip is tending the farm. Move to take control.' : 'You’re in control.')
  }
  targetAt(x: number, y: number): Target {
    const tile: XY = [x, y]
    const t =
      this.villagers.find((t) => t.x === x && t.y === y) ||
      this.map.blocks.get(key(x, y)) ||
      this.map.list.find((t) => t.x === x && t.y === y && t.kind === 'mushroom')
    return t ? { tile: [t.x, t.y], thing: t } : { tile }
  }
  describe(target: Target) {
    const {
      tile: [x, y],
      thing: t,
    } = target
    if (t) {
      if (t.kind === 'villager') return 'Talk to ' + people[t.variant].name
      if (t.kind === 'rail') return ''
      if (t.kind === 'chest' && this.w.room <= 5 && this.w.stats['chest' + this.w.room])
        return 'Empty chest'
      if (t.kind === 'cherry') return 'Cherry blossom'
      if (t.kind === 'apple' || t.kind === 'oak' || t.kind === 'pine' || t.kind === 'stump')
        return 'Gather timber'
      const label: Partial<Record<Thing['kind'], string>> = {
        hen: 'Care for hens',
        cow: 'Care for cows',
        cat: 'Pet the barn cat',
        ore: 'Mine sun crystal',
        rock: 'Break rock',
        mushroom: 'Pick mushroom',
        bush: 'Gather berries',
        house: 'Enter farmhouse',
        market: 'Bramble Market',
        mill: 'Windfall Mill',
        well: 'Refill water',
        exit: 'Leave',
        bed: 'Sleep until morning',
        sign: 'View valley map',
        stove: 'Kitchen',
        mine: 'Starlit Mine',
        bench: 'Workshop',
        table: 'Recipe book',
        beacon: 'Ferry Beacon',
        ladder: 'Descend',
      }
      return label[t.kind] ?? t.kind[0].toUpperCase() + t.kind.slice(1)
    }
    if (this.w.room) return ''
    if (ground(x, y) === 'water') return this.selected === 2 ? 'Refill water' : 'Cast fishing line'
    const p = this.w.plots[key(x, y)]
    if (this.placing) return 'Place ' + items[this.placing]
    if (p?.crop >= 0)
      return crops[p.crop].name + ' · ' + (ready(p) ? 'Harvest' : p.wet ? 'Watered' : 'Needs water')
    if (arable(x, y))
      return !p
        ? 'Till soil'
        : this.selected === 1
          ? 'Clear tilled soil'
          : 'Plant ' + crops[this.w.seed].name + (this.selected === 3 ? ' row' : '')
    return ''
  }
  walk(tile: XY) {
    this.select(0)
    this.show(null)
    this.aim({ tile, exact: true })
  }
  range({ tile: [x, y], thing }: Target) {
    return !thing && !this.w.room && ground(x, y) === 'water' && this.selected === 6 ? 5.5 : 1.45
  }
  aim(target: Target) {
    if (this.scene) return
    this.resetWalk()
    const [x, y] = target.tile
    const interact = !target.exact && !!this.describe(target)
    const route = this.map.route([this.w.x, this.w.y], [x, y], interact ? this.range(target) : 0)
    if (!route) {
      this.auto = false
      return this.fail(
        !this.w.room && ground(x, y) === 'water'
          ? 'Aim near the shore or equip the rod to cast farther.'
          : 'Choose a reachable spot on the bank or path.',
      )
    }
    this.path = route
    if (interact) this.target = target
    if (!route.length && !this.moving && this.target) {
      this.target = undefined
      this.act(target)
    }
    this.update(false)
  }
  keyboardAction() {
    if (this.scene === 'fish') {
      this.reel()
      return
    }
    if (this.scene) return
    if (this.auto) this.resetWalk()
    this.auto = false
    if (this.moving || this.path.length) {
      // Buffer the interaction while Pip finishes a step or a map route.
      // A click on an interactive object already includes the action.
      this.keys.clear()
      this.pendingUse = !this.target
      return
    }
    this.pendingUse = false
    this.target = undefined
    const { x, y, facing } = this.w
    const front = directions[facing]
    const candidates = [front, [0, 0], ...directions].map(([dx, dy]) => this.targetAt(x + dx, y + dy))
    const target = candidates.find((t) => !!this.describe(t))
    if (target) this.act(target)
    else this.ping('Move closer or click the spot you want to use.', 0)
  }
  act(target: Target) {
    const { thing: t, tile } = target
    const [x, y] = tile,
      w = this.w,
      f = this.f
    if (Math.hypot(w.x - x, w.y - y) > this.range(target)) return
    if (x !== w.x || y !== w.y)
      w.facing = Math.abs(x - w.x) > Math.abs(y - w.y) ? (x > w.x ? 1 : 3) : y > w.y ? 0 : 2
    this.swing = performance.now()
    this.lastTool = 0
    this.impact = tile
    const id = key(x, y)
    if (t) {
      if (gatherable.includes(t.kind)) return this.gather(t)
      switch (t.kind) {
        case 'house':
          this.teleport(6, 8, 9)
          this.ping('Home sweet home')
          return
        case 'bed':
          this.sleep()
          return
        case 'bench':
          this.show('craft')
          return
        case 'stove':
        case 'table':
          this.show('brew')
          return
        case 'sign':
          this.show('map')
          return
        case 'well':
          w.water = maxWater(w)
          this.ping('Watering can refilled')
          return
        case 'hen':
        case 'cow':
          this.show('barn')
          return
        case 'cat':
          if (w.stats.cat !== w.day) {
            w.stats.cat = w.day
            gain(w, 32)
            this.pop(tile, 'A gift from the cat!', 32)
          } else this.ping('Prrrr…')
          return
        case 'market':
        case 'bakery':
        case 'barn':
        case 'mill':
        case 'mine':
        case 'beacon':
          this.show(t.kind)
          return
        case 'villager': {
          const friend = this.villagers[t.variant]
          if (t.x !== friend.x || t.y !== friend.y) {
            this.aim(this.targetAt(friend.x, friend.y))
            return
          }
          this.person = t.variant
          if (!w.talked[this.person]) count(w, 'met')
          if (w.talked[this.person] !== w.day) {
            w.talked[this.person] = w.day
            w.bonds[this.person]++
            award(f, w, 3, 3)
          }
          if (this.auto) {
            const p = people[this.person]
            record(w, 'Stopped to chat with ' + p.name + '.')
            this.ping(p.name + ' · “' + p.lines[0] + '”')
            return
          }
          this.show('talk')
          return
        }
        case 'lamp':
        case 'sprinkler':
          if (w.machines[id]) {
            gain(w, t.kind === 'lamp' ? 29 : 28)
            delete w.machines[id]
            this.syncLamps()
            this.rebuild()
            this.ping('Returned to your pack.')
          } else this.ping('An old brass lantern. It glows at dusk.', 0)
          return
        case 'cherry':
          this.ping('Blossoms drift toward the river.', 0)
          return
        case 'chest': {
          if (w.room === 6) {
            this.show('pack')
            return
          }
          if (w.stats['chest' + w.room]) return this.fail('You already recovered this fragment.')
          count(w, 'chest' + w.room)
          gain(w, 31)
          gain(w, 12)
          f.coins += 25
          record(w, 'Recovered the star fragment on floor ' + w.room + '.')
          this.ping('Star fragment found!   +25 coins   +1 crystal', 990)
          return
        }
        case 'exit':
          if (w.room === 6) this.teleport(0, 13, 16)
          else this.teleport(0, 44, 7)
          this.ping(this.title)
          return
        case 'ladder':
          if (w.room === 5) {
            this.teleport(0, 44, 7)
            this.ping('Back on the ridge.')
            return
          }
          if ((w.stats['dug' + w.room] || 0) < 3)
            return this.fail('Mine three rocks on this floor to uncover the ladder.')
          this.enterMine(w.room + 1)
          return
      }
      return
    }
    if (w.room) return
    if (ground(x, y) === 'water') {
      if (this.selected === 2) {
        w.water = maxWater(w)
        this.ping('Watering can refilled.')
        return
      }
      if (!this.spend(3)) return
      this.lastTool = 6
      this.fishingAt = tile
      this.fishStart = performance.now()
      this.fishCenter = 0.3 + Math.random() * 0.4
      this.fishWins = 0
      this.show('fish')
      return
    }
    if (this.placing) {
      if (
        !this.map.open(x, y) ||
        w.plots[id] ||
        (x === w.x && y === w.y) ||
        ground(x, y) !== 'grass' ||
        !arable(x, y)
      )
        return this.fail('Use a bare grassy square in a farm bed.')
      if (w.bag[this.placing] < 1) return this.fail('Craft another one at home.')
      const item = this.placing === 28 ? 'sprinkler' : 'lamp'
      w.machines[id] = item
      w.bag[this.placing]--
      this.syncLamps()
      this.rebuild()
      this.placing = 0
      this.ping('Placed ' + item + '.')
      return
    }
    if (!arable(x, y)) return
    const p = w.plots[id]
    if (p && ready(p)) {
      if (!this.spend(1)) return
      const item = p.crop + 5,
        qty =
          1 +
          (seasonsOf(w.day) === crops[p.crop].season ? 1 : 0) +
          (f.upgrades.includes('hen') ? 1 : 0) +
          (w.skills[0] >= 100 ? 1 : 0)
      gain(w, item, qty)
      count(w, 'harvest')
      award(f, w, 0, 4)
      p.age = 0
      p.crop = -1
      p.wet = false
      this.pop(tile, '+' + qty + ' ' + items[item], item)
      return
    }
    if (!p) {
      if (!this.spend(2)) return
      this.lastTool = 1
      w.plots[id] = { crop: -1, age: 0, wet: weather(w.day) === 'Rain' }
      this.pop(tile, 'Tilled', 0)
      return
    }
    if (p.crop < 0) {
      if (this.selected === 1) {
        this.lastTool = 1
        delete w.plots[id]
        this.pop(tile, 'Cleared')
        return
      }
      if (!w.seeds[w.seed])
        return this.fail('Out of seeds. Choose another crop or visit Bramble Market.')
      if (!w.energy) return this.fail('Eat something or rest at home before planting.')
      this.lastTool = 3
      let planted = 0
      for (const dx of this.selected === 3 ? [0, 1, -1] : [0]) {
        const bed = w.plots[key(x + dx, y)]
        if (bed?.crop !== -1 || !w.seeds[w.seed] || !w.energy) continue
        w.energy--
        w.seeds[w.seed]--
        bed.crop = w.seed
        bed.age = 0
        planted++
        count(w, 'plant')
        award(f, w, 0, 1)
      }
      this.pop(tile, planted + ' ' + crops[p.crop].name + ' sown', 18)
      return
    }
    if (p.wet) return this.ping(crops[p.crop].days - p.age + ' more watered night(s) to harvest.', 0)
    if (!w.water) return this.fail('Refill at the well or select Water and click the river.')
    if (!this.spend(1)) return
    this.lastTool = 2
    w.water--
    const radius = w.perks.includes('Copper can') ? 1 : 0
    for (const [k, q] of Object.entries(w.plots)) {
      const [a, b] = point(k)
      if (Math.max(Math.abs(x - a), Math.abs(y - b)) <= radius && !q.wet) {
        q.wet = true
        count(w, 'water')
      }
    }
    award(f, w, 0, 1)
    this.pop(tile, 'Watered', 1)
  }
  gather(t: Thing) {
    const w = this.w
    if (w.depletion[t.id]) return
    const mineral = t.kind === 'rock' || t.kind === 'ore',
      soft = t.kind === 'bush' || t.kind === 'mushroom'
    this.lastTool = soft ? 0 : mineral ? 5 : 4
    if (!this.spend(soft ? 1 : (mineral ? 4 : 5) - (this.selected === this.lastTool ? 2 : 0))) return
    const item = soft ? (t.kind === 'bush' ? 14 : 32) : mineral ? (t.kind === 'ore' ? 12 : 11) : 10
    const qty =
      (item === 12 || item === 32 ? 1 : item === 10 ? 3 : 2) *
        (w.perks.includes('Steel tools') ? 2 : 1) +
      (item === 12 && closeFriends(w, 3) ? 1 : 0)
    gain(w, item, qty)
    award(this.f, w, 1, soft ? 2 : 4)
    if (w.room) count(w, 'dug' + w.room)
    w.depletion[t.id] = w.day + (mineral || soft ? 1 : 3)
    this.rebuild()
    this.pop([t.x, t.y], '+' + qty + ' ' + items[item], item)
  }
  enterMine(floor: number) {
    const w = this.w
    if (!w.best) {
      const cost: Cost = [
        [10, 6],
        [11, 4],
      ]
      if (!has(w, cost)) return this.fail('Gather 6 timber and 4 stone to repair the entry.')
      pay(w, cost)
      record(w, 'Repaired the mine entrance.')
    }
    w.best = Math.max(floor, w.best)
    this.teleport(floor, 12, 14)
    this.show(null)
    this.ping('Floor ' + floor + ' · Look for the golden chest')
  }
  reel() {
    if (this.scene !== 'fish') return
    const w = this.w
    if (Math.abs(this.fishingPosition - this.fishCenter) > this.fishingWidth / 2) {
      this.show(null)
      this.fail('It slipped away! Try again.')
      return
    }
    if (++this.fishWins < 2) {
      this.fishCenter = this.fishCenter > 0.5 ? 0.27 : 0.73
      this.update(false)
      if (w.sound) this.sound(800)
      return
    }
    const fish = w.time >= 1080 || weather(w.day) === 'Rain' ? 26 : 13
    gain(w, fish)
    count(w, 'fish')
    award(this.f, w, 2, 9)
    const pearl = w.stats.fish % (w.perks.includes('Silk line') ? 2 : 4) === 0
    if (pearl) gain(w, 33)
    this.show(null)
    this.ping('Caught ' + items[fish] + (pearl ? ' and a pearl!' : '!'), 970)
  }
  sleep(late = false) {
    const w = this.w
    nextDay(w, late)
    this.teleport(0, 13, 16)
    this.selected = 0
    this.placing = 0
    this.show('night')
  }
  eat(id: number) {
    if (!treats[id] || !this.w.bag[id]) return
    if (this.w.energy >= this.energy) return this.fail('Already at full energy.')
    this.w.bag[id]--
    this.w.energy = Math.min(this.energy, this.w.energy + treats[id])
    this.ping('Enjoyed ' + items[id].toLowerCase() + '.')
  }
  purchase(id: number, qty: number) {
    const total = crops[id].cost * qty
    if (this.f.coins < total) return this.fail('You need more coins.')
    this.f.coins -= total
    this.w.seeds[id] += qty
    this.w.seed = id
    this.ping('+' + qty + ' ' + crops[id].name + ' seeds')
  }
  sell(id: number, qty: number) {
    if (!prices[id] || qty <= 0 || this.w.bag[id] < qty) return
    this.w.bag[id] -= qty
    count(this.w, 'sale', qty)
    const gold = this.value(id) * qty
    this.f.coins += gold
    this.ping('Sold ' + qty + ' ' + items[id] + ' · +' + gold + ' coins')
  }
  value(id: number) {
    return Math.floor(
      prices[id] * (this.f.upgrades.includes('bees') ? 2 : 1) * (this.w.skills[3] >= 100 ? 1.2 : 1),
    )
  }
  craft(r: Recipe) {
    if (!has(this.w, r.cost)) return this.fail('Missing ingredients.')
    pay(this.w, r.cost)
    const qty = r.place === 'Kitchen' && this.w.perks.includes('Star press') ? 2 : 1
    gain(this.w, r.id, qty)
    award(this.f, this.w, 3, 6)
    count(this.w, r.place === 'Kitchen' ? 'cook' : 'build')
    this.ping('Made ' + qty + ' ' + items[r.id])
  }
  upgrade(i: number) {
    const u = upgradesList[i],
      w = this.w
    if (w.perks.includes(u.name) || this.f.coins < u.gold || !has(w, u.cost))
      return this.fail('More materials or coins needed.')
    pay(w, u.cost)
    this.f.coins -= u.gold
    w.perks.push(u.name)
    record(w, 'Built ' + u.name + '.')
    this.ping(u.name + ' equipped!')
  }
  order() {
    const w = this.w,
      i = this.person,
      p = people[i],
      n = w.requests[i]
    const [id, qty] = p.orders[n % 3]
    if (w.bag[id] < qty) return this.fail('Bring ' + qty + ' ' + items[id] + ' to ' + p.name + '.')
    w.bag[id] -= qty
    w.requests[i]++
    w.bonds[i] += 3
    count(w, 'order')
    const coins = prices[id] * qty + 45
    this.f.coins += coins
    award(this.f, w, 3, 10)
    record(w, p.name + ' received ' + items[id] + '.')
    this.ping('Delivered! +' + coins + ' coins and +3 friendship', 890)
  }
  gift(id: number) {
    const w = this.w,
      i = this.person
    if (w.given[i] === w.day || !w.bag[id] || !prices[id]) return
    w.bag[id]--
    w.given[i] = w.day
    count(w, 'gift')
    this.giftMode = false
    const liked = people[i].likes === id
    w.bonds[i] += liked ? 4 : 2
    this.ping(liked ? 'My favorite! How did you know?  +4 friendship' : 'Thank you, Pip!  +2 friendship')
  }
  handleBarn(action: string) {
    const w = this.w
    if (action === 'Feed') {
      if (w.fed === w.day) return
      if (!w.bag[8]) return this.fail('Feed your animals 1 wheat.')
      w.bag[8]--
      w.fed = w.day
      count(w, 'feed')
      this.ping('The barn is fed for today.')
    } else if (action === 'Collect') {
      if (w.collected === w.day || w.fed !== w.day) return this.fail('Feed the barn first.')
      const eggs = w.hens + (this.f.upgrades.includes('hen') ? 1 : 0) + (w.pet === w.day ? 1 : 0)
      gain(w, 15, eggs)
      gain(w, 25, w.cows)
      w.collected = w.day
      award(this.f, w, 0, 6)
      this.ping('+' + eggs + ' eggs   +' + w.cows + ' milk')
    } else if (action === 'Pet') {
      if (w.pet === w.day) return
      w.pet = w.day
      this.ping('Happy hens lay an extra egg today.')
    } else {
      const hen = action === 'Hen',
        gold = hen ? 90 : 200
      if ((hen ? w.hens >= 6 : w.cows >= 4) || this.f.coins < gold)
        return this.fail('Check your coins and barn capacity.')
      this.f.coins -= gold
      if (hen) w.hens++
      else w.cows++
      this.ping('A new ' + action.toLowerCase() + ' joined your farm.')
    }
  }
  claim() {
    const w = this.w
    if (!chapterReady(w)) return
    const chapter = chapters[w.chapter++]
    this.f.coins += chapter.gold
    this.f.xp += 40
    record(w, 'Completed “' + chapter.name + '”.')
    this.ping('Chapter complete!   +' + chapter.gold + ' coins   +40 XP', 1040)
  }
  syncLamps() {
    if (!this.w.stats.lit)
      this.w.stats.lamp = Object.values(this.w.machines).filter((m) => m === 'lamp').length
  }
  get freight() {
    return cargo[(this.w.stats.shipments || 0) % cargo.length]
  }
  ship() {
    const w = this.w,
      r = this.freight
    if (!w.stats.festival || w.stats.sailed === w.day || !has(w, r.cost))
      return this.fail('Check the manifest and the ferry schedule.')
    pay(w, r.cost)
    this.f.coins += r.gold
    award(this.f, w, 3, 50)
    count(w, 'shipments')
    w.stats.sailed = w.day
    record(w, 'Sent “' + r.name + '” to ' + r.destination + '.')
    this.ping('Ferry dispatched! +' + r.gold + ' coins and +50 XP', 940)
  }
  light() {
    const w = this.w
    if (w.chapter === 6 && !w.stats.lit) {
      const cost: Cost = [
        [12, 3],
        [31, 5],
      ]
      this.syncLamps()
      if (!has(w, cost) || (w.stats.lamp || 0) < 3)
        return this.fail('Place three lamps and bring the missing pieces.')
      pay(w, cost)
      count(w, 'lit')
      record(w, 'The beacon is shining again.')
      this.show('journal')
    } else if (w.chapter >= 7 && w.time >= 1080) {
      if (!w.stats.festival) count(w, 'festival')
      w.completedDay = w.day
      this.show('festival')
    }
  }
  private chooseChore() {
    const w = this.w
    if (this.tired) {
      const snack = [16, 14, 5, 6].find((i) => w.bag[i])
      if (snack) {
        this.eat(snack)
        return
      }
      this.auto = false
      this.ping('Pip needs a meal or a night’s rest.')
      return
    }
    if (!pace(this.f)) {
      this.auto = false
      return
    }
    const near = ([a, b]: XY) => Math.hypot(w.x - a, w.y - b)
    const plots = Object.entries(w.plots).sort(([a], [b]) => near(point(a)) - near(point(b)))
    const active = plots.find(([, p]) => ready(p)) ?? plots.find(([, p]) => p.crop >= 0 && !p.wet)
    const empty = plots.find(([, p]) => p.crop < 0)
    let tile: XY
    if (active) tile = !ready(active[1]) && !w.water ? [19, 15] : point(active[0])
    else if (empty && w.seeds.some(Boolean)) {
      if (!w.seeds[w.seed]) w.seed = w.seeds.findIndex(Boolean)
      tile = point(empty[0])
    } else {
      const harvest = crops.findIndex((_, i) => w.bag[5 + i] > 5)
      if (harvest !== -1) {
        if (near([40, 14]) <= 1.5) {
          this.sell(harvest + 5, w.bag[5 + harvest] - 5)
          return
        }
        this.walkForTrade()
        return
      }
      const friend = this.villagers.find((t) => w.talked[t.variant] !== w.day)
      if (friend) {
        this.aim(this.targetAt(friend.x, friend.y))
        return
      }
      const resource = this.map.list
        .filter((t) => ['bush', 'mushroom', 'rock', 'stump'].includes(t.kind))
        .sort((a, b) => near([a.x, a.y]) - near([b.x, b.y]))
        .find((t) => near([t.x, t.y]) < 10 && this.map.route([w.x, w.y], [t.x, t.y], 1.45))
      if (!resource) {
        this.auto = false
        this.ping('Chores finished. Rest at home to grow your crops.')
        return
      }
      tile = [resource.x, resource.y]
    }
    this.aim(this.targetAt(...tile))
  }
  private walkForTrade() {
    const route = this.map.route([this.w.x, this.w.y], [40, 15], 0)
    if (!route) this.auto = false
    else this.path = route
  }
  // Preserve the clock and the pack while the window is unattended. Keep the
  // world reference stable because the controls and the renderer share it.
  idle(now: number, realTime = Date.now()) {
    this.lastFrame = now
    if (realTime - this.f.last < 5000) return
    const before = condition(this.f).weeds
    const next = advance(this.f, realTime)
    Object.assign(this.w, next.world)
    Object.assign(this.f, next, { world: this.w })
    if (condition(this.f).weeds !== before) this.rebuild()
    this.update(true)
  }
  tick(now: number) {
    const w = this.w
    const dt = Math.min(0.09, (now - (this.lastFrame || now)) * 0.001)
    this.lastFrame = now
    if (this.until && now >= this.until) {
      this.notice = ''
      this.until = 0
      this.update(false)
    }
    if (this.scene) return
    const time = Date.now()
    if (this.f.paused) this.f.progressAt += Math.max(0, time - this.f.last)
    const old = condition(this.f).weeds
    this.f.last = Math.max(this.f.last, time)
    if (condition(this.f).weeds !== old) {
      this.rebuild()
      this.f.boost = 0
    }
    w.time += dt * 2
    if (w.time >= 1440) {
      this.sleep(true)
      return
    }
    if (this.moving) {
      const speed =
        (w.perks.includes('Boots') ? 6.7 : 5.1) * (this.auto ? Math.max(0.7, pace(this.f)) : 1)
      const step = (a: number, b: number) => a + Math.sign(b - a) * Math.min(Math.abs(a - b), dt * speed)
      this.px = step(this.px, w.x)
      this.py = step(this.py, w.y)
      if (!this.moving && !this.path.length && !this.target && !this.keys.size) {
        this.lastSave = now
        this.update(true)
      }
    }
    if (!this.moving) {
      const dir = [...this.keys].at(-1)
      let step: XY | undefined
      if (dir !== undefined) {
        w.facing = Number(dir)
        const [dx, dy] = directions[w.facing]
        step = [w.x + dx, w.y + dy]
      } else if (this.path.length) step = this.path.shift()
      else if (this.pendingUse) this.keyboardAction()
      else if (this.target) {
        const target = this.target
        this.target = undefined
        this.act(target)
        this.idleTime = now
      } else if (this.auto && now - this.idleTime > 1150 / Math.max(0.5, pace(this.f))) {
        this.idleTime = now
        this.chooseChore()
      }
      if (step && this.map.open(...step)) {
        const [x, y] = step
        w.facing = x === w.x ? (y > w.y ? 0 : 2) : x > w.x ? 1 : 3
        w.x = x
        w.y = y
      }
    }
    if (now - this.lastUi > 240) {
      const save = now - this.lastSave > 5000
      if (save) this.lastSave = now
      this.lastUi = now
      this.update(save)
    }
  }
}
