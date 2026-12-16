import type { Farm } from '../farm'
import type { Job } from './autoplay'
import { farmSky, tend } from './garden'
import { Grid, landscape, places, type XY } from './map'
import { clock, goods, location, names, nextActor, residents, settlement, value } from './residents'
import {
  count,
  crops,
  grow,
  items,
  maxEnergy,
  maxWater,
  point,
  practice,
  ready,
  recipes,
  record,
  seasons,
  seasonsOf,
  treats,
} from './state'
import { actionName, cast, quote, type Plan } from './village'

type Args = Record<string, string>
type Action = {
  args: Record<string, string[]>
  cost: number
  destination: (params: Args) => XY
  icon: number
  tool: number
  apply: (params: Args, line: string) => string
}
const tile = (place: string): XY => {
  const [, x, y] = places.find(([name]) => name === place)!
  return [x, y]
}
const inventory = (stock: number[]) =>
  Object.fromEntries(stock.flatMap((qty, i) => (qty ? [[goods[i], qty]] : [])))
const byId = (stock: number[], filter: (id: number) => boolean = () => true) =>
  stock.flatMap((qty, i) => (qty && filter(i) ? [goods[i]] : []))
const list = (values: string[]) => values.join(', ')
const marketValue = (i: number) => Math.max(1, Math.floor(value[i] * 0.75))
const handiwork: [string, number, string][] = [
  ['Glass bell', 12, 'Tidepool Glassworks'],
  ['Chimes', 11, 'Windmill'],
  ['Watercolor', 14, 'Rosebank School'],
  ['Lantern', 29, 'Fir Hollow Light'],
  ['Carving', 10, 'The Letter Tree'],
  ['Smoked trout', 13, 'Ferry house'],
  ['Seed parcel', items.length, 'Market'],
  ['Painted invitation', 7, 'Alder Post'],
  ['Warm buns', 16, 'Bakery'],
]
const recipeBook = recipes.map(
  ({ id, cost }) => goods[id] + ' = ' + cost.map(([i, n]) => n + ' ' + goods[i]).join(' + '),
)
const minutes = { brief: 30, steady: 60, long: 120 }

// Construct capabilities from resources, never from a routine, story chapter or quota.
// These closures operate on a private copy. Only finish() commits a chosen action.
function world(f: Farm) {
  const life = f.village?.life ? structuredClone(f.village.life) : settlement(f)
  const { market } = life,
    w = f.world,
    people = residents(f, life),
    i = nextActor(life),
    me = people[i]
  const origin: XY = [me.x, me.y],
    others = people.filter((p) => p !== me),
    everyone = others.map((p) => p.name)
  const find = (name: string) => people.find((p) => p.name === name)!
  const energy = i ? 100 : maxEnergy(w)
  const capacity = i ? 15 : maxWater(w)
  const here = () => origin
  const grid = new Grid(me.room, landscape({ ...w, room: me.room }, 0))
  const reachable = grid.reachableFrom(origin)
  const actions = new Map<string, Action>()
  const add = (
    name: string,
    args: Action['args'],
    cost: number,
    destination: Action['destination'],
    icon: number,
    apply: Action['apply'],
    tool = 0,
  ) => {
    if (me.energy < cost || Object.values(args).some((values) => !values.length)) return
    // Each destination depends on at most one parameter. Other parameters
    // (e.g. what to give) remain independent of the path to a recipient.
    if (destination !== here) {
      const key = ['to', 'place', 'plot', 'piece', 'item'].find((k) => k in args)
      if (key) {
        args[key] = args[key].filter((v) => reachable(destination({ [key]: v }), key === 'place'))
        if (!args[key].length) return
      } else if (!reachable(destination({}))) return
    }
    actions.set(name, { args, cost, destination, icon, apply, tool })
  }
  const at = (place: string) => () => tile(place)
  const visits = others.filter((p) => p.room === me.room).map((p) => p.name)
  const meet = ({ to }: Args): XY => [find(to).x, find(to).y]
  const owned = byId(me.stock)
  const train = (skill: number) => {
    if (!i) practice(f, skill)
  }
  const deposit = (id: number, n = 1) => {
    me.stock[id] += n
  }
  const recover = (n: number) => {
    const before = me.energy
    me.energy = Math.max(before, Math.min(energy, before + n))
    return me.energy - before
  }

  const publish = (text: string) => {
    life.board = ['Day ' + w.day + ' · ' + me.name + ' · ' + text, ...life.board].slice(0, 4)
  }
  add('post_notice', {}, 0, here, 19, (_, line) => {
    publish(line)
    return 'posted a public notice.'
  })
  add('reflect', {}, 0, here, 19, () => 'paused to think.')
  add('rest', {}, 0, here, 23, () => 'rested and recovered ' + recover(20) + ' energy.')
  add('sleep', {}, 0, here, 19, () => 'slept and recovered ' + recover(energy) + ' energy.')
  add('eat', { item: byId(me.stock, (id) => !!treats[id]) }, 0, here, 16, ({ item }) => {
    const id = goods.indexOf(item)
    me.stock[id]--
    return 'ate ' + item + ' and recovered ' + recover(treats[id]) + ' energy.'
  })
  add('write_letter', { to: everyone }, 0, here, 19, ({ to }) => 'sent a letter to ' + to + '.')
  add('talk', { to: visits }, 1, meet, 19, ({ to }) => 'spoke with ' + to + '.')
  add('give', { to: visits, item: owned }, 1, meet, 19, ({ item, to }) => {
    const id = goods.indexOf(item)
    me.stock[id]--
    find(to).stock[id]++
    return 'gave ' + item + ' to ' + to + '.'
  })
  // One unit stays in escrow until the other person chooses, or the seller withdraws.
  if (!me.offer)
    add(
      'offer_sale',
      {
        to: everyone,
        item: owned,
        price: ['1', '3', '5', '10', '15', '20', '25', '30', '40', '50', '75', '100', '150', '200'],
      },
      0,
      here,
      19,
      ({ to, item, price }) => {
        const id = goods.indexOf(item)
        me.stock[id]--
        me.offer = { to: find(to).name, item: id, price: Number(price) }
        return 'offered ' + item + ' to ' + to + ' for ' + price + ' coins.'
      },
    )
  else
    add('withdraw_sale', { to: [me.offer.to] }, 0, here, 19, () => {
      const { item, to } = me.offer!
      deposit(item)
      delete me.offer
      return 'withdrew the offer of ' + goods[item] + ' to ' + to + '.'
    })
  const offers = others.filter((p) => p.offer?.to === me.name)
  add(
    'accept_sale',
    { to: offers.filter((p) => p.offer!.price <= me.coins).map((p) => p.name) },
    0,
    here,
    19,
    ({ to }) => {
      const seller = find(to),
        { item, price } = seller.offer!
      me.coins -= price
      seller.coins += price
      deposit(item)
      delete seller.offer
      return 'bought ' + goods[item] + ' from ' + to + ' for ' + price + ' coins.'
    },
  )
  add('decline_sale', { to: offers.map((p) => p.name) }, 0, here, 19, ({ to }) => {
    const seller = find(to),
      { item } = seller.offer!
    seller.stock[item]++
    delete seller.offer
    return 'declined ' + to + '’s offer of ' + goods[item] + '.'
  })

  if (me.room) {
    add('go_outside', {}, 0, here, 23, () => {
      ;[me.x, me.y] = tile(me.room === 6 ? 'Home' : 'Mines')
      me.room = 0
      return 'stepped outside.'
    })
  } else {
    add(
      'travel',
      { place: places.map(([place]) => place) },
      1,
      ({ place }) => tile(place),
      23,
      ({ place }) => 'visited ' + place + '.',
    )
    add(
      'buy',
      { item: byId(market.stock, (id) => value[id] > 0 && value[id] <= me.coins) },
      1,
      at('Market'),
      19,
      ({ item }) => {
        const id = goods.indexOf(item),
          price = value[id]
        me.coins -= price
        market.coins += price
        market.stock[id]--
        deposit(id)
        return 'bought ' + item + ' for ' + price + ' coins at market.'
      },
    )
    add(
      'sell',
      { item: byId(me.stock, (id) => value[id] > 0 && marketValue(id) <= market.coins) },
      1,
      at('Market'),
      19,
      ({ item }) => {
        const id = goods.indexOf(item),
          price = marketValue(id)
        me.coins += price
        market.coins -= price
        me.stock[id]--
        market.stock[id]++
        return 'sold ' + item + ' for ' + price + ' coins at market.'
      },
    )
    const sites = ['11,18', '11,21', '25,18', '25,21', '22,20', '24,21'].filter((k) => {
      const [x, y] = point(k)
      return !w.plots[k] && grid.open(x, y) && !people.some((p) => !p.room && p.x === x && p.y === y)
    })
    add(
      'install',
      { item: byId(me.stock, (id) => id === 28 || id === 29), plot: sites },
      4,
      ({ plot }) => point(plot),
      28,
      ({ item, plot }) => {
        me.stock[goods.indexOf(item)]--
        w.machines[plot] = item === 'Lamp' ? 'lamp' : 'sprinkler'
        w.stats.lamp = Object.values(w.machines).filter((m) => m === 'lamp').length
        return 'installed a ' + item + ' at ' + plot + '.'
      },
    )
    const plots = Object.entries(w.plots)
    const seeds = byId(me.stock, (id) => id >= items.length)
    add(
      'sow',
      { plot: plots.filter(([, p]) => p.crop < 0).map(([k]) => k), seed: seeds },
      4,
      ({ plot }) => point(plot),
      18,
      ({ plot, seed }) => {
        const id = goods.indexOf(seed)
        me.stock[id]--
        Object.assign(w.plots[plot], { crop: id - items.length, age: 0 })
        train(0)
        return 'sowed ' + seed + ' at ' + plot + '.'
      },
      1,
    )
    add('save_seed', { item: byId(me.stock, (id) => id >= 5 && id <= 9) }, 2, here, 18, ({ item }) => {
      const id = goods.indexOf(item)
      me.stock[id]--
      deposit(items.length + id - 5, 2)
      return 'saved two seeds from one ' + item + '.'
    })
    if (me.water < capacity)
      add(
        'refill',
        {},
        1,
        () => [19, 15],
        1,
        () => {
          me.water = capacity
          return 'filled the watering can at the well.'
        },
      )
    if (me.water)
      add(
        'water',
        { plot: plots.filter(([, p]) => p.crop >= 0 && !ready(p) && !p.wet).map(([k]) => k) },
        3,
        ({ plot }) => point(plot),
        1,
        ({ plot }) => {
          me.water--
          w.plots[plot].wet = true
          train(0)
          count(w, 'water')
          return 'watered ' + crops[w.plots[plot].crop].name + ' at ' + plot + '.'
        },
        2,
      )
    add(
      'harvest',
      { plot: plots.filter(([, p]) => ready(p)).map(([k]) => k) },
      4,
      ({ plot }) => point(plot),
      23,
      ({ plot }) => {
        const p = w.plots[plot],
          id = p.crop + 5,
          n = !i && f.upgrades.includes('hen') ? 2 : 1
        deposit(id, n)
        p.crop = -1
        p.age = 0
        train(0)
        return 'picked ' + n + ' ' + goods[id] + ' at ' + plot + '.'
      },
      1,
    )
    add(
      'fish',
      { place: places.map(([p]) => p).filter((p) => p.endsWith('pier')) },
      6,
      ({ place }) => tile(place),
      13,
      ({ place }) => {
        const id = w.time >= 1080 ? 26 : 13
        deposit(id)
        train(2)
        return 'caught a ' + goods[id] + ' at ' + place + '.'
      },
      6,
    )
    const yields: Record<string, number> = {
      bush: 14,
      mushroom: 32,
      rock: 11,
      oak: 10,
      pine: 10,
      ore: 12,
    }
    const resources = grid.list.filter((t) => t.kind in yields && reachable([t.x, t.y]))
    const gather = (item: string) =>
      resources
        .filter((t) => goods[yields[t.kind]] === item)
        .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))
    add(
      'gather',
      { item: [...new Set(resources.map((t) => goods[yields[t.kind]]))] },
      5,
      ({ item }) => {
        const t = gather(item)[0]
        return [t.x, t.y]
      },
      10,
      ({ item }) => {
        const t = gather(item)[0]
        w.depletion[t.id] = w.day + 3
        deposit(goods.indexOf(item))
        train(1)
        return 'gathered ' + item + '.'
      },
      3,
    )
    if (!w.depletion.ridge)
      add(
        'mine',
        {},
        9,
        at('Mines'),
        12,
        () => {
          w.depletion.ridge = w.day + 1
          deposit(12)
          train(1)
          return 'mined a sun crystal at the ridge.'
        },
        4,
      )
    if (w.fed !== w.day && (w.hens || w.cows) && me.stock[8])
      add('feed_animals', {}, 3, at('Barn'), 8, () => {
        w.fed = w.day
        me.stock[8]--
        return 'fed wheat to the animals.'
      })
    if (w.fed === w.day && w.collected !== w.day && (w.hens || w.cows))
      add('collect_produce', {}, 3, at('Barn'), 15, () => {
        w.collected = w.day
        deposit(15, w.hens)
        deposit(25, w.cows)
        return 'collected ' + w.hens + ' eggs and ' + w.cows + ' milk.'
      })
    if (!w.depletion.honey)
      add('collect_honey', {}, 5, at('Honeymead'), 30, () => {
        w.depletion.honey = w.day + 2
        deposit(30)
        return 'collected a jar of honey.'
      })
    add(
      'make',
      {
        item: recipes
          .filter((r) => r.cost.every(([id, n]) => me.stock[id] >= n))
          .map((r) => goods[r.id]),
      },
      5,
      ({ item }) =>
        tile(
          recipes.find((r) => r.id === goods.indexOf(item))!.place === 'Kitchen' ? 'Bakery' : 'Windmill',
        ),
      16,
      ({ item }) => {
        const recipe = recipes.find((r) => r.id === goods.indexOf(item))!
        for (const [id, n] of recipe.cost) me.stock[id] -= n
        deposit(recipe.id)
        train(3)
        return 'made ' + item + '.'
      },
    )
    add(
      'create',
      { piece: handiwork.filter(([, id]) => me.stock[id]).map(([piece]) => piece) },
      4,
      ({ piece }) => tile(handiwork.find(([name]) => piece === name)![2]),
      29,
      ({ piece }) => {
        const [, id, place] = handiwork.find(([name]) => piece === name)!
        me.stock[id]--
        publish(piece + ' on display at ' + place)
        count(w, 'artwork' + me.name)
        train(3)
        return 'created a ' + piece + ' at ' + place + '.'
      },
    )
    if (!w.stats['table' + me.name])
      add(
        'bring_dish',
        { item: byId(me.stock, (id) => !!treats[id]) },
        2,
        at('Beacon'),
        16,
        ({ item }) => {
          me.stock[goods.indexOf(item)]--
          w.stats['table' + me.name] = 1
          let result = 'brought ' + item + ' to the long table.'
          if (names.every((name) => w.stats['table' + name])) {
            for (const name of names) delete w.stats['table' + name]
            count(w, 'suppers')
            result += ' All nine places at the river are set.'
          }
          return result
        },
      )
  }
  return { life, w, people, i, me, actions, origin, offers, market, grid }
}

// Explicit game-only projection. No task text, chat, personal journals or other minds.
export function perception(f: Farm) {
  const { life, w, me, people, i, actions, offers, market } = world(f)
  const interests = new Set([...byId(me.stock), ...byId(market.stock)])
  const showOffer = (p: typeof me) =>
    p.offer && { from: p.name, to: p.offer.to, item: goods[p.offer.item], price: p.offer.price }
  return {
    version: 2,
    turn: f.turn,
    day: w.day,
    minute: Math.floor(w.time),
    season: seasons[seasonsOf(w.day)],
    weather: farmSky(f),
    actor: me.name,
    places: Object.fromEntries(people.map((p, j) => [p.name, location(f, p) + ' · ' + cast[j].job])),
    self: {
      job: cast[i].job,
      goal: me.goal,
      inbox: me.inbox,
      energy: me.energy,
      water: me.water,
      coins: me.coins,
      inventory: inventory(me.stock),
      interactions: Object.fromEntries(names.map((n, j) => [n, me.contacts[j]])),
      offers: [me, ...offers].filter((p) => p.offer).map(showOffer),
    },
    public: {
      market: {
        coins: market.coins,
        inventory: inventory(market.stock),
        prices: Object.fromEntries(
          [...interests]
            .map((n) => goods.indexOf(n))
            .filter((id) => value[id])
            .map((id) => [goods[id], [value[id], marketValue(id)]]),
        ),
      },
      beds: Object.entries(w.plots).map(
        ([k, p]) =>
          k +
          ' ' +
          (p.crop < 0
            ? 'empty'
            : crops[p.crop].name + ' ' + (ready(p) ? 'ripe' : p.wet ? 'wet' : 'dry')),
      ),
      board: life.board,
      recipes: [...recipeBook, ...handiwork.map(([name, id]) => name + ' = 1 ' + goods[id])],
      table: names.filter((n) => w.stats['table' + n]),
      barn: { hens: w.hens, cows: w.cows, fed: w.fed === w.day },
    },
    actions: Object.fromEntries([...actions].map(([name, a]) => [name, { args: a.args, cost: a.cost }])),
  }
}
export function agencyJob(f: Farm, plan: Plan): Job | undefined {
  if (plan.version !== 2 || plan.turn !== f.turn || plan.beats.length !== 1) return
  const b = plan.beats[0],
    params = b.params,
    goal = b.goal,
    pace = b.pace
  const { life, w, me, people, i, actions, origin, grid } = world(f)
  const action = actions.get(b.action)
  if (
    !action ||
    !params ||
    !goal ||
    !pace ||
    b.actor !== me.name ||
    b.to !== params.to ||
    Object.keys(params).length !== Object.keys(action.args).length ||
    !Object.entries(action.args).every(([k, values]) => values.includes(params[k]))
  )
    return
  const { cost, destination, icon, tool, apply } = action
  const target = destination(params)
  const route = target === origin ? [] : grid.route(origin, target, params.place ? 0 : 1.45)
  if (!route) return
  const walk = route.length * 420,
    duration = walk + { brief: 50000, steady: 68000, long: 90000 }[pace]
  const details = list(
    [params.item ?? params.seed ?? params.place ?? params.piece, params.to].filter(Boolean),
  )
  const label = me.name + ' · ' + actionName(b.action) + (details ? ' · ' + details : '')
  return {
    label,
    line: quote(b),
    tile: target,
    route,
    walk,
    duration,
    tool,
    icon,
    finish() {
      const now = clock(f)
      ;[me.x, me.y] = route.at(-1) ?? origin
      me.energy -= cost
      me.goal = goal
      me.inbox = []
      me.ready = now + (b.action === 'sleep' ? 360 : minutes[pace])
      const picked = b.action === 'harvest' ? w.plots[params.plot].crop : undefined
      const result = me.name + ' ' + apply(params, b.line)
      if (b.to) {
        const j = names.indexOf(b.to),
          other = people[j]
        me.contacts[j]++
        other.contacts[i]++
        other.inbox = [...other.inbox, result + ' “' + b.line + '”'].slice(-5)
        const friend = i || j
        if (
          (!i || !j) &&
          ['give', 'talk', 'write_letter'].includes(b.action) &&
          friend <= 4 &&
          w.talked[friend - 1] !== w.day
        ) {
          w.talked[friend - 1] = w.day
          w.bonds[friend - 1]++
          f.friendship++
        }
      }
      for (const [j, p] of people.entries()) {
        const { x, y, energy, water, stock, coins, ready, goal, inbox, offer, contacts } = p
        life.people[j] = { ready, goal, inbox, offer, contacts }
        if (j) life.neighbors[j - 1] = { x, y, energy, water, stock, coins }
        else {
          Object.assign(w, {
            x,
            y,
            energy,
            water,
            room: p.room,
            bag: stock.slice(0, items.length),
            seeds: stock.slice(items.length),
          })
          if (!p.room) w.mine = 0
          f.coins = coins
        }
      }
      const outcome = result + tend(f, !i ? picked : undefined)
      f.crops = w.bag.slice(5, 10).reduce((a, b) => a + b, 0)
      record(w, result + ' “' + b.line + '”')
      count(w, 'played', duration)
      const next = Math.max(now, life.people[nextActor(life)].ready)
      if (next > now) {
        const day = 1 + Math.floor(next / 1080)
        while (w.day < day) {
          w.day++
          w.stats.shift = 0
          grow(w)
          for (const [id, until] of Object.entries(w.depletion))
            if (until <= w.day) delete w.depletion[id]
        }
        w.time = 360 + (next % 1080)
      }
      f.turn++
      f.village = { ...f.village!, life }
      return outcome
    },
  }
}

export function livingJob(f: Farm): Job {
  const plan = f.village?.plan
  const selected = plan && agencyJob(f, plan)
  if (selected) return selected
  const life = f.village?.life ?? settlement(f)
  const p = residents(f, life)[nextActor(life)]
  return {
    waiting: true,
    label: plan ? 'Waiting for the valley to sync' : p.name + ' is thinking',
    tile: [p.x, p.y],
    route: [],
    walk: 0,
    duration: 30000,
    tool: 0,
    icon: 19,
    finish() {
      throw new Error('No valid decision')
    },
  }
}
