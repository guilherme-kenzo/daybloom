import { sheets, sprite, type Sheet } from './art'
import { box, oval, paintGround, T } from './terrain'
import { animals, ground, hash, docks, type Thing, type XY, type Kind } from './map'
import { point, ready, crops, icons, seasonsOf, weather } from './state'
import { deliveryFor } from './story'
import { roadside } from './garden'
import type { View } from './view'

type Draw = [number, () => void]
const sprites: Partial<Record<Kind, [Sheet, number, number, number]>> = {
  school: ['horizons', 0, 5.7, 5.35],
  lighthouse: ['horizons', 1, 5.5, 6.6],
  guild: ['horizons', 2, 5.8, 5.55],
  observatory: ['horizons', 3, 5.5, 5.7],
  post: ['horizons', 4, 5.4, 5.1],
  apiary: ['horizons', 5, 5.15, 5.1],
  kiosk: ['horizons', 6, 3.3, 3.2],
  lanternTree: ['horizons', 7, 5.9, 5.5],
  shoal: ['horizons', 9, 1.6, 1.23],
  mirror: ['horizons', 11, 1.55, 1.85],
  house: ['buildings', 0, 5.85, 6.1],
  barn: ['buildings', 1, 5.4, 5.38],
  market: ['buildings', 2, 5.65, 5.18],
  bakery: ['buildings', 3, 5.45, 5.22],
  mill: ['buildings', 4, 4.65, 6.2],
  mine: ['buildings', 5, 5.55, 4.95],
  oak: ['nature', 0, 3.7, 3.5],
  pine: ['nature', 1, 2.98, 4.05],
  apple: ['nature', 2, 3.35, 3.2],
  cherry: ['nature', 3, 3.87, 3.62],
  bush: ['nature', 4, 1.3, 1],
  rock: ['nature', 5, 1.12, 0.94],
  stump: ['nature', 6, 1.35, 1],
  ore: ['nature', 7, 1.4, 1.3],
  well: ['nature', 8, 1.8, 1.9],
  sign: ['nature', 9, 1.12, 1.38],
  lamp: ['nature', 10, 0.98, 1.72],
  chest: ['nature', 11, 1.25, 1],
  hen: ['items', 20, 0.78, 0.79],
  cow: ['items', 21, 1.33, 1.1],
  cat: ['items', 22, 0.96, 0.87],
  mushroom: ['harbor', 6, 0.66, 0.62],
  sprinkler: ['harbor', 3, 1.3, 1.1],
}
const textures = {} as Record<Sheet, HTMLImageElement>
const cache = new Map<number, HTMLCanvasElement>()
export async function loadArt() {
  await Promise.all(
    (Object.keys(sheets) as Sheet[]).map(async (s) => {
      if (textures[s]?.complete) return
      const image = new Image()
      image.src = '/valley/' + s + '.webp'
      await image.decode()
      textures[s] = image
    }),
  )
}
function floorOf(game: View) {
  const w = game.w
  const id = w.room === 6 ? 5 : w.room ? 4 : seasonsOf(w.day)
  if (!cache.has(id)) {
    const surface = document.createElement('canvas')
    surface.width = game.map.width * T
    surface.height = game.map.height * T
    if (w.room) {
      const ctx = surface.getContext('2d')!
      ctx.drawImage(w.room === 6 ? textures.room : textures.mine, 0, 0, surface.width, surface.height)
    }
    if (cache.size >= 3) cache.delete(cache.keys().next().value!)
    cache.set(id, surface)
  }
  return cache.get(id)!
}
const limit = (n: number, min: number, max: number) =>
  min > max ? (min + max) / 2 : Math.max(min, Math.min(max, n))
export class Painter {
  c: CanvasRenderingContext2D
  nightMap = document.createElement('canvas')
  constructor(
    public canvas: HTMLCanvasElement,
    public game: View,
  ) {
    this.c = canvas.getContext('2d', { alpha: false })!
  }
  draw(sheet: Sheet, i: number, x: number, y: number, w: number, h: number, flip = false) {
    const ctx = this.c
    ctx.save()
    ctx.translate(Math.round(x), Math.round(y))
    if (flip) ctx.scale(-1, 1)
    ctx.drawImage(
      textures[sheet],
      ...sheets[sheet].boxes[i],
      -Math.round(w / 2),
      -Math.round(h),
      Math.round(w),
      Math.round(h),
    )
    ctx.restore()
  }
  glow(x: number, y: number, r: number, colour = '#ffe17ba0') {
    const ctx = this.c,
      g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, colour)
    g.addColorStop(1, '#ffc43900')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  furniture(t: Thing, x: number, y: number) {
    const c = this.c
    const rect = (dx: number, dy: number, w: number, h: number, col: string) =>
      box(c, x + dx, y + dy, w, h, col)
    const wood = (dx: number, dy: number, w: number, h: number) => {
      rect(dx, dy, w, h, '#572e27')
      rect(dx + 2, dy + 2, w - 4, h - 5, '#a75c33')
      rect(dx + 2, dy + 2, w - 4, h * 0.52, '#cf8443')
      rect(dx + 2, dy + 2, w - 4, 2, '#ffce7b')
    }
    switch (t.kind) {
      case 'rail':
        if (t.variant) wood(-3, -33, 7, 36)
        else {
          wood(-16, -16, 33, 7)
          wood(-16, -8, 33, 6)
        }
        wood(-4, -23, 9, 25)
        rect(-2, -15, 3, 3, '#774029')
        break
      case 'weed':
        for (let i = -2; i <= 2; i++) {
          rect(i * 4, -16 + Math.abs(i) * 3, 4, 16 - Math.abs(i) * 3, '#346636')
          rect(i * 4, -23 + Math.abs(i) * 3, 4, 12, '#83a12c')
          rect(i * 5, -27 + Math.abs(i) * 3, 4, 5, '#bacc57')
        }
        break
      case 'exit':
        rect(-15, -20, 30, 17, '#301f31')
        for (let i = 0; i < 4; i++) rect(-12, -i * 4 - 7, 24, 2, '#dfae72')
        this.marker(x, y - 25, '↓', '#ffe398')
        break
      case 'ladder':
        wood(-10, -56, 6, 56)
        wood(5, -56, 6, 56)
        for (let i = 1; i <= 6; i++) wood(-10, -i * 8, 20, 6)
        this.marker(x, y - 36, '↑', '#ffe398')
        break
      case 'beacon':
        wood(-43, -16, 87, 16)
        wood(-26, -30, 52, 16)
        this.draw('nature', 10, x, y - 21, 55, 88)
        if (this.game.w.stats.lit) {
          this.draw('nature', 7, x, y - 11, 39, 35)
          this.glow(x + 13, y - 65, 86)
        } else this.marker(x, y - 119, '✦', '#ffffbc')
    }
  }
  marker(x: number, y: number, label: string, col: string) {
    const c = this.c
    c.font = '900 13px sans-serif'
    c.textAlign = 'center'
    c.lineWidth = 3
    c.strokeStyle = '#4a2531'
    c.strokeText(label, x, y)
    c.fillStyle = col
    c.fillText(label, x, y)
  }
  ferry(now: number, x: number, y: number, aboard: boolean) {
    const c = this.c,
      w = this.game.w
    const east = (aboard && this.game.job.tile[0] > w.x) || (aboard && this.game.f.world.x === 48)
    const dir = east ? 1 : -1
    y += Math.sin(now * 0.0023) * 2.8
    oval(c, x, y - 3, 58, 9, '#14234372')
    for (let i = 0; i < 10; i++) {
      const t = (i * 0.1 + now * 0.00055) % 1
      const wake = aboard ? dir * (47 + t * 48) : 0
      box(
        c,
        x - wake - 18 + Math.sin(now * 0.002 + i) * 8,
        y + i * 2,
        27 - i * 2,
        2,
        i % 3 ? '#b9ffedd1' : '#ffd17c87',
      )
    }
    this.draw('harbor', 9, x, y, 155, 110, east)
    if (aboard) {
      c.save()
      c.beginPath()
      c.rect(x - 32, y - 67, 64, 22)
      c.clip()
      const hasGuest = w.chapter === 7 && w.stats.passenger
      this.draw('people', 0, x + (hasGuest ? 14 : 0), y - 30, 34, 42)
      if (hasGuest) this.draw('horizons', 13, x - 14, y - 31, 28, 36)
      c.restore()
      if (w.stats.parcel) this.draw('harbor', 11, x - 39 * dir, y - 34, 30, 28)
    }
    this.glow(x - 52, y - 62, 34)
    this.glow(x + 52, y - 62, 34)
  }
  landing(now: number) {
    const c = this.c,
      u = now / 1000
    for (let i = 0; i < 25; i++) {
      const t = (u * 0.068 + hash(i, 13)) % 1
      const lx = (33 + hash(i, 81) * 21) * T + Math.sin(u + i) * 6,
        ly = (36 - 13 * t) * T
      const size = 13 + hash(i, 15) * 13
      c.globalAlpha = Math.min(1, t * 6, (1 - t) * 6)
      this.glow(lx, ly - size * 0.5, size * 1.8, '#ff8e38ae')
      this.draw('harbor', 10, lx, ly, size * 0.77, size)
      c.globalAlpha = 1
    }
    for (let i = 0; i < 3; i++) {
      const cycle = u * 0.38 + i / 3,
        t = cycle % 1
      const a = (36 + hash(Math.floor(cycle), i) * 15) * T,
        b = (24 + hash(i, Math.floor(cycle)) * 4) * T
      c.globalAlpha = (1 - t) ** 2
      for (let k = 0; k < 28; k++) {
        const angle = (k * Math.PI) / 14,
          r = (80 + 15 * (k % 2)) * Math.sqrt(t)
        box(
          c,
          a + Math.cos(angle) * r,
          b + Math.sin(angle) * r + 32 * t * t,
          3,
          3,
          ['#ffce55', '#ffa4dd', '#c9fff1'][i],
        )
      }
      c.globalAlpha = 1
    }
  }
  paint(now: number) {
    const c = this.c,
      g = this.game,
      w = g.w,
      canvas = this.canvas
    const width = canvas.clientWidth,
      height = canvas.clientHeight,
      dpr = Math.min(devicePixelRatio, 2)
    if (!width || !height) return
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }
    const outdoor = w.room === 0,
      home = w.room === 6,
      night = g.light >= 1080
    const shower = g.sky === 'Rain' && weather(w.day) === 'Clear' && g.px < 30 && g.py < 29
    const rain = outdoor && (weather(w.day) !== 'Clear' || shower)
    const season = seasonsOf(w.day)
    // Keep the yard steady for short jobs. Follow Pip beyond its edges.
    const s = outdoor
      ? Math.max(width / 54, Math.min(width / 29, height / 12.8))
      : Math.max(height / 13, Math.min(width / 22, height / 8.9))
    const W = width / s,
      H = height / s
    const cx =
      g.px + 0.5 - limit(g.px - 18, -6, 6) * Math.max(0, 1 - Math.max(0, Math.abs(g.px - 18) - 6) / 12)
    const yardBias = limit(1 - Math.abs(g.py - 18) / 10, 0, 1) * limit((35 - g.px) / 9, 0, 1)
    const pierBias = limit(1 - Math.abs(g.py - 36) / 5, 0, 1) * limit((g.px - 43) / 5, 0, 1) * 2.4
    const cy = outdoor
      ? g.py - 1.4 + pierBias - (0.25 + limit((g.py - 18) * 0.8, -2.3, 1.9)) * yardBias
      : g.py - 0.5
    const x0 = limit(outdoor ? cx - W / 2 : (g.map.width - W) / 2, 0, g.map.width - W)
    const y0 = limit(cy - H / 2, 0, g.map.height - H)
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.fillStyle = home ? '#302030' : '#17132a'
    c.fillRect(0, 0, width, height)
    c.scale(s / T, s / T)
    c.translate(-Math.round(x0 * T), -Math.round(y0 * T))
    c.imageSmoothingEnabled = false
    if (outdoor) paintGround(c, season, x0, y0, W, H)
    else {
      const base = floorOf(g)
      const sky = c.createRadialGradient(
        base.width / 2,
        base.height / 2,
        10,
        base.width / 2,
        base.height / 2,
        base.width * 0.78,
      )
      sky.addColorStop(0, home ? '#9d5439' : '#443354')
      sky.addColorStop(1, '#1e1523')
      c.fillStyle = sky
      c.fillRect(x0 * T - 1, y0 * T - 1, W * T + 3, H * T + 3)
      c.drawImage(base, 0, 0)
      if (w.mine) {
        if (w.stats['seal' + w.mine] && !w.stats['chest' + w.mine]) {
          for (let i = 0; i < 17; i++) {
            const phase = (now / 2800 + i / 17) % 1
            this.glow(
              (12.5 + 7 * phase) * T,
              (2.6 + 3 * phase - Math.sin(phase * Math.PI) * 1.2) * T,
              9,
              '#ffd572bf',
            )
          }
        }
        const colors = ['', '#f4b4480c', '#288acb22', '#19ddbd19', '#c969de20', '#f2477028']
        box(c, 0, 0, base.width, base.height, colors[w.mine])
        for (let i = 0; i < 60; i++) {
          const x = hash(i, w.mine) * base.width,
            y = hash(i, 17) * (base.height - 40) + 20
          if ((i + 1) % 4 === 0) this.glow(x, y, 8, '#56cfd566')
          box(c, x, y + Math.sin(i + now / 600) * 6, 1, 2, '#bdf8e8ac')
        }
      }
    }
    const inside = (x: number, y: number) =>
      x >= x0 - 4 && x <= x0 + W + 4 && y >= y0 - 1 && y <= y0 + H + 7
    const draw: Draw[] = [],
      lights: XY[] = []
    const pos = (v: number) => v * T + T / 2
    if (outdoor) {
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(g.map.height, y0 + H + 1); y++)
        for (let x = Math.max(0, Math.floor(x0)); x < Math.min(g.map.width, x0 + W + 1); x++) {
          if (ground(x, y) !== 'water') continue
          const a = hash(x, y),
            px = pos(x) + Math.sin(now / 900 + a * 12) * 7
          if (a > 0.45) box(c, px, pos(y) + a * 9, 5 + Math.sin(now / 500 + a * 17) * 4, 1.5, '#b0faf3')
          if (a < 0.25) {
            c.save()
            c.translate(
              pos(x) + Math.cos(now * 0.0004 + a * 19) * 12,
              pos(y) + Math.sin(now * 0.0009 + a * 30) * 4,
            )
            oval(c, 0, 0, 7, 3, '#075d8166')
            box(c, 6, -2, 4, 5, '#075d8166')
            c.restore()
          }
        }
      for (const [x, y] of [
        [52, 40],
        [63, 44],
        [75, 40],
        [86, 44],
        [97, 40],
        [71, 45],
        [84, 39],
        [56, 47],
        [103, 43],
      ]) {
        if (!inside(x, y)) continue
        const ship = x === 84 || x === 56 || x === 103
        const a = pos(x),
          b = pos(y) + Math.sin(now * 0.002 + x) * 3 + 12
        oval(c, a, b, ship ? 38 : 12, 5, '#06417061')
        this.draw('horizons', ship ? 10 : 8, a, b, ship ? 85 : 25, ship ? 80 : 36)
        if (!ship && w.stats.lit) lights.push([a, b - 29])
      }
      if (!w.stats.planks && w.chapter < 3) {
        for (let i = 0; i < 4; i++) box(c, 47 * T + i * 21, 36 * T + (i % 2) * 13, 14, 9, '#643b2e')
      }
      if (w.stats.letters >= 5 || (w.stats.letters === 4 && w.stats.errand)) {
        for (const x of [67, 76, 96, 46, 77]) {
          const y = x === 67 ? 25 : x === 76 ? 14 : x === 96 ? 29 : 55
          if (!inside(x, y)) continue
          draw.push([
            y + 0.05,
            () => {
              for (let i = -5; i <= 5; i++) {
                const ax = pos(x + i * 0.41),
                  ay = pos(y) - 82 + Math.cos(i * 0.3) * 15 + Math.sin(now * 0.002 + i) * 2
                box(c, ax - 8, ay, 15, 2, '#603639')
                for (let n = 0; n < 5; n++)
                  box(
                    c,
                    ax - 5 + n,
                    ay + 2 * n,
                    11 - n * 2,
                    2,
                    ['#65dafc', '#ffdd69', '#f98186'][(i + 6) % 3],
                  )
              }
            },
          ])
        }
      }
      if (w.stats.letters >= 5 || (w.stats.letters === 4 && w.stats.errand)) {
        // The orchard school races tiny boats on the sheltered side of the pier.
        for (let i = 0; i < 5; i++) {
          const phase = (now / 16000 + i / 5) % 1
          const a = pos(78.5 + phase * 5),
            b = pos(38 + (i % 3) * 0.43) + Math.sin(now / 520 + i) * 3
          box(c, a - 9, b + 1, 18, 2, '#fff3d3')
          box(c, a - 8, b - 4, 16, 4, '#9c562d')
          box(c, a - 2, b - 18, 2, 14, '#583043')
          for (let k = 0; k < 6; k++)
            box(
              c,
              a,
              b - 17 + k * 2,
              k + 3,
              2,
              ['#66e2ff', '#ffbb41', '#ff9496', '#fff7b9', '#eeeefc'][i],
            )
        }
      }
      if ((w.stats.signal || w.stats.code) && inside(77, 54) && night) {
        const flash = (now / 580) % 8
        if (flash < 5 && flash % 2 < 0.8) this.glow(pos(77), pos(54) - 150, 188, '#fff4b891')
      }
      // Four roadside beds are replanted in turn as the valley prospers.
      const colors = [
        '#ffe279',
        '#8cafff',
        '#bc8bf1',
        '#ffbd39',
        '#ff98c6',
        '#688dff',
        '#ff9337',
        '#ffc087',
        '#bd80fa',
        '#fa4c62',
        '#f7fafc',
        '#e99ace',
      ]
      for (const [i, [x, y]] of roadside.entries()) {
        const species = w.stats['border' + i]
        if (species === undefined || !inside(x, y)) continue
        const petal = colors[species] ?? '#fff0c1'
        const a = pos(x),
          b = pos(y)
        oval(c, a, b + 6, 20, 7, '#472e3a66')
        box(c, a - 17, b - 1, 34, 9, '#703c34')
        box(c, a - 18, b, 36, 4, '#de8251')
        for (let n = 0; n < 7; n++) {
          const stem = a - 14 + n * 4.5,
            h = 7 + hash(n, species) * 10
          const u = stem + Math.round(Math.sin(now / 1100 + n * 0.3) * 1.5)
          box(c, stem - 1, b - h, 2, h, '#28603b')
          box(c, stem - 3, b - 5, 6, 4, '#82b849')
          box(c, u - 4, b - h - 2, 8, 5, petal)
          box(c, u - 2, b - h - 4, 4, 9, petal)
          box(c, u - 1, b - h - 1, 3, 3, '#ffec8b')
        }
      }
      for (const [k, p] of Object.entries(w.plots)) {
        const [x, y] = point(k)
        if (!inside(x, y)) continue
        const a = pos(x),
          b = pos(y)
        box(c, a - 16, b - 16, 32, 32, '#884428')
        box(c, a - 15, b - 15, 30, 30, p.wet ? '#773f30' : '#b56536')
        for (let i = 0; i < 3; i++) {
          box(c, a - 14, b - 10 + i * 10, 28, 5, p.wet ? '#512c27' : '#90452b')
          box(c, a - 12, b - 11 + i * 10, 24, 2, p.wet ? '#996143' : '#da8c46')
        }
        for (let i = 0; i < 14; i++)
          box(c, a - 14 + hash(i, x) * 27, b - 13 + hash(i, y) * 25, 2, 2, p.wet ? '#502932' : '#814427')
        if (p.crop >= 0) {
          const mature = ready(p)
          const size = mature ? 29 : 16 + Math.floor((p.age / crops[p.crop].days) * 8)
          draw.push([
            y + 0.13,
            () => {
              oval(c, a, b + 8, 12, 5, '#42242e87')
              this.draw('items', mature || p.age > 0 ? p.crop + 5 : 23, a, b + 11, size, size)
              if (mature && hash(x, y) > 0.48 && Math.sin(now * 0.003 + x * 3 + y * 2) > 0.7) {
                box(c, a + 9, b - 13, 6, 2, '#fffba8')
                box(c, a + 11, b - 15, 2, 6, '#fffba8')
              }
              if (p.wet) box(c, a + 9, b + 10, 4, 2, '#99eafa')
            },
          ])
        }
      }
      for (const [x, y] of [
        [10, 16],
        [16, 16],
        [21, 14],
        [27, 14],
        [11, 23],
        [25, 23],
        [40, 16],
        [53, 15],
        [14, 26],
        [20, 16],
        [73, 14],
        [79, 14],
        [93, 28],
        [99, 28],
        [43, 55],
        [49, 55],
        [74, 55],
        [80, 55],
        [66, 26],
        [68, 26],
        ...[11, 12, 13, 14, 20, 21, 22, 23].map((x) => [x, 56]),
      ]) {
        draw.push([y, () => this.draw('items', 24, pos(x), pos(y) + 8, 35, 38)])
      }
    }
    const all = [...g.map.list, ...g.villagers, ...animals(w, g.f.upgrades)]
    for (const t of all) {
      if (!inside(t.x, t.y)) continue
      const n = hash(t.x, t.y)
      const animal = t.kind === 'hen' || t.kind === 'cow' || t.kind === 'cat'
      const npc = t.kind === 'villager'
      const x = pos(t.x) + (animal ? Math.sin(now * 0.00086 + n * 17) * 13 : 0)
      const y =
        pos(t.y) + (t.kind === 'rail' ? 4 : 12) + (animal ? Math.sin(now * 0.001 + n * 17) * 4 : 0)
      const spec: (typeof sprites)[Kind] = npc
        ? t.variant === 8
          ? ['people', 0, 37 / T, 45 / T]
          : [t.variant < 4 ? 'people' : 'horizons', 12 + (t.variant % 4), 37 / T, 45 / T]
        : sprites[t.kind]
      let specSeason: number | undefined
      if (season === 3) {
        if (t.kind === 'pine') specSeason = 14
        else if (t.kind === 'oak' || t.kind === 'cherry' || t.kind === 'apple') specSeason = 13
      } else if (season === 2 && (t.kind === 'oak' || t.kind === 'cherry')) specSeason = 12
      else if (season === 1 && t.kind === 'cherry') specSeason = 15
      const wide = spec ? spec[2] * T : 28,
        high = spec ? spec[3] * T : 31
      if (home) {
        if (t.kind === 'stove') this.glow(x - 8, y - 12, 38, '#ffcd506e')
        continue
      }
      if (t.kind === 'lamp' || t.kind === 'stove') lights.push([x + 6, y - 28])
      if (t.kind === 'beacon' && w.stats.lit) lights.push([x + 13, y - 67])
      if (t.kind === 'lighthouse' && (w.stats.signal || w.stats.code))
        lights.push([x, y - 162], [x, y - 53])
      if (t.kind === 'mirror') lights.push([x, y - 33])
      if (t.kind === 'lanternTree') lights.push([x - 58, y - 53], [x + 33, y - 91], [x, y - 52])
      if (spec?.[0] === 'horizons' && ![1, 7, 9, 11].includes(spec[1]) && !npc)
        lights.push([x, y - 34], [x - 42, y - 48], [x + 42, y - 48])
      if (t.kind === 'ore') lights.push([x, y - 15])
      if (t.kind === 'house') lights.push([x - 51, y - 44], [x + 51, y - 44], [x, y - 124], [x, y - 8])
      if (t.kind === 'barn') lights.push([x, y - 68], [x - 50, y - 46], [x + 51, y - 46])
      if (t.kind === 'bakery' || t.kind === 'market' || t.kind === 'mill')
        lights.push([x, y - 27], [x - 46, y - 52], [x + 51, y - 52])
      draw.push([
        t.y + (animal ? 0.35 : 0),
        () => {
          if (!spec) {
            this.furniture(t, x, y)
            return
          }
          const a = npc ? 37 : wide,
            b = npc ? 45 : high
          oval(c, x + 3, y - 2, a * 0.48, Math.min(15, a * 0.18), '#34234142')
          const obstruct = t.y > g.py && t.y - g.py < b / T && Math.abs(t.x - g.px) < (a / T) * 0.49
          if (obstruct) c.globalAlpha = 0.46
          const shift = npc || animal ? Math.floor(Math.sin(now * 0.004 + t.x * 5) * 1.2) : 0
          if (t.kind === 'chest' && w.room < 6 && w.stats['chest' + w.room]) c.globalAlpha = 0.34
          if (specSeason !== undefined) this.draw('harbor', specSeason, x, y, a, b)
          else
            this.draw(
              spec[0],
              spec[1],
              x,
              y + shift,
              a,
              b,
              animal && Math.cos(now * 0.00086 + n * 17) < 0,
            )
          c.globalAlpha = 1
          if (npc && g.bubble && t.x === g.impact[0] && t.y === g.impact[1])
            this.marker(x, y - 52 + Math.sin(now * 0.005) * 3, '♥', '#ff7e93')
          if (t.kind === 'house' || t.kind === 'bakery') {
            for (let i = 0; i < 4; i++) {
              const p = (now * 0.00022 + i * 0.25) % 1
              oval(
                c,
                x - a * 0.28 + p * 18,
                y - b - p * 35,
                3 + p * 5,
                4 + p * 6,
                'rgba(255,248,221,' + (0.42 - p * 0.42) + ')',
              )
            }
          }
        },
      ])
    }
    const bird = g.job.bird
    if (bird && inside(...bird.tile)) {
      const [x, y] = bird.tile
      draw.push([
        y + 1.2,
        () => {
          const flit = Math.max(0, Math.sin(now / 2100)) ** 5
          const dir = (g.job.route.at(-1)?.[0] ?? g.f.world.x) > x ? 1 : -1
          const a = pos(x) - dir * (Math.round(Math.sin(now / 2400) * 6) + 29)
          const b = pos(y) - 15 - Math.round(flit * 32 + 2 * Math.sin(now / 450))
          oval(c, a, pos(y) + 3, 11, 4, '#29254456')
          c.save()
          c.translate(a, b)
          c.scale(dir, 1)
          box(c, -9, -5, 18, 13, '#382b46')
          box(c, 0, -11, 11, 13, '#382b46')
          box(c, -7, -4, 15, 10, bird.breast)
          box(c, 1, -9, 9, 8, bird.crown)
          box(c, -14, -4, 7, 4, bird.crown)
          box(c, -9, flit > 0.1 ? -6 + Math.round(Math.sin(now / 70) * 6) : -4, 11, 7, bird.crown)
          box(c, 6, -7, 3, 3, '#271f32')
          box(c, 10, -4, 5, 3, '#ffb544')
          box(c, -4, 8, 2, 3, '#bb6a2d')
          box(c, 3, 8, 2, 3, '#bb6a2d')
          c.restore()
        },
      ])
    }
    const px = pos(g.px),
      py = pos(g.py) + 11,
      moving = g.moving
    const sailing = !!g.job.boat
    if (outdoor && w.stats.lit && !sailing) {
      const moored =
        w.stats.returnDock ||
        (w.stats.arrived
          ? deliveryFor(w).dock
          : w.chapter === 7 && w.stats.outbound && !w.stats.homecoming
            ? 2
            : 0)
      const [x, y] = docks[moored],
        dy = moored === 2 ? -1 : 1
      if (inside(x, y)) draw.push([y + dy, () => this.ferry(now, pos(x), pos(y + dy) + 23, false)])
    }
    draw.push([
      g.py + 0.38,
      () => {
        if (sailing) {
          this.ferry(now, px, py + 18, true)
          return
        }
        const face = w.facing
        const frame = (face === 2 ? 8 : face === 0 ? 0 : 4) + (moving ? Math.floor(now / 113) % 4 : 0)
        const swing = now - g.swing < 280 && g.swing > 0
        oval(c, px, py - 1, 15, 5, '#30213566')
        this.draw(
          g.actor > 4 ? 'horizons' : 'people',
          g.actor ? 12 + ((g.actor - 1) % 4) : frame,
          px,
          py +
            (swing
              ? 3
              : moving
                ? Math.floor(Math.sin(now * 0.014) * 2)
                : Math.round(Math.sin(now * 0.003))),
          48,
          57,
          face === 3,
        )
        if (swing && g.lastTool) {
          const phase = (now - g.swing) / 280,
            dir = face === 3 ? -1 : 1
          c.save()
          c.translate(px + dir * 13, py - 9)
          c.rotate(dir * (phase * 2.4 - 1.2))
          this.draw('items', icons[g.lastTool], 0, 0, 26, 26, face === 3)
          c.restore()
        }
      },
    ])
    draw.sort((a, b) => a[0] - b[0]).forEach((d) => d[1]())
    if (g.fishing) {
      const x = pos(g.impact[0]),
        y = pos(g.impact[1]) + Math.sin(now / 160) * 2
      c.beginPath()
      c.moveTo(px, py - 22)
      c.quadraticCurveTo((px + x) / 2, Math.min(y, py) - 48, x, y)
      c.strokeStyle = '#fff7df'
      c.lineWidth = 1
      c.stroke()
      oval(c, x, y + 1, 9, 3, '#cbf9ffac')
      box(c, x - 3, y - 6, 6, 6, '#da5134')
      box(c, x - 3, y - 7, 6, 3, '#fffcec')
    }
    if (g.swing && now - g.swing < 480 && g.lastTool) {
      const phase = (now - g.swing) / 480
      for (let i = 0; i < 10; i++) {
        const x = pos(g.impact[0]) + Math.cos(i * 7) * phase * 23
        const y = pos(g.impact[1]) - Math.sin(phase * Math.PI) * (12 + i) + phase * 7
        box(
          c,
          x,
          y,
          3 - phase * 2,
          4 - phase * 3,
          g.lastTool === 2 || g.lastTool === 6 ? '#8eeaff' : i % 2 ? '#fff5aa' : '#ffad5e',
        )
      }
    }
    if (outdoor && (night || rain || g.light > 970)) {
      const tint = Math.min(0.92, Math.max(0, (g.light - 1020) / 170))
      c.save()
      c.globalCompositeOperation = 'multiply'
      if (rain) box(c, x0 * T - 2, y0 * T - 2, W * T + 5, H * T + 5, shower ? '#b8d6ff5a' : '#8aa6dd80')
      if (g.light > 970 && g.light < 1200)
        box(
          c,
          x0 * T - 2,
          y0 * T - 2,
          W * T + 5,
          H * T + 5,
          'rgba(255,155,99,' + Math.sin(((g.light - 970) / 230) * Math.PI) * 0.55 + ')',
        )
      if (tint) {
        const mask = this.nightMap,
          m = mask.getContext('2d')!
        const width = Math.ceil(W * T) + 4,
          height = Math.ceil(H * T) + 4
        if (mask.width !== width || mask.height !== height) {
          mask.width = width
          mask.height = height
        }
        const dx = Math.floor(x0 * T) - 2,
          dy = Math.floor(y0 * T) - 2
        box(m, 0, 0, width, height, '#4959b4')
        const light = (x: number, y: number, size: number, core: string) => {
          const a = x - dx,
            b = y - dy
          const halo = m.createRadialGradient(a, b, 4, a, b, size)
          halo.addColorStop(0, core)
          halo.addColorStop(0.32, '#ffbd7abe')
          halo.addColorStop(1, '#ffc98a00')
          m.fillStyle = halo
          m.fillRect(a - size, b - size, size * 2, size * 2)
        }
        for (const [a, b] of lights) light(a, b, 95, '#fff6bc')
        if (w.completedDay === w.day) light(43 * T, 32 * T, 238, '#fffcde')
        light(px, py - 14, 108, '#fff4e4')
        c.globalAlpha = tint
        c.drawImage(mask, dx, dy)
      }
      c.restore()
      if (tint)
        box(c, x0 * T - 2, y0 * T - 2, W * T + 5, H * T + 5, 'rgba(38,25,100,' + tint * 0.12 + ')')
    }
    if (night || !outdoor) {
      c.save()
      c.globalCompositeOperation = 'screen'
      for (const [x, y] of lights) {
        this.glow(x, y, night && outdoor ? 42 : 38, night && outdoor ? '#ff983b75' : '#56cfd56e')
        if (night && outdoor) this.glow(x, y, 11, '#ffdf91c0')
      }
      if (w.mine) this.glow(px, py - 12, 74, '#ffc56540')
      c.restore()
    }
    if (outdoor && inside(43, 32) && w.stats.fitted && night) {
      const flash = (now / 540) % 8
      if (flash < 5 && flash % 2 < 0.85) this.glow(pos(43) + 13, pos(31) - 53, 130, '#fff9b6bf')
    }
    if (outdoor && w.completedDay === w.day && inside(43, 32)) this.landing(now)
    if (outdoor) {
      const snow = weather(w.day) === 'Snow'
      for (let i = 0; i < (rain ? (shower ? 95 : 200) : 35); i++) {
        const a = x0 * T + (hash(i, 7) * W * T + Math.sin(i + now / 2000) * 9)
        const b =
          y0 * T + ((hash(i, 3) * H * T + now * (rain ? (snow ? 0.033 : 0.37) : 0.009)) % (H * T))
        if (rain && !snow) {
          c.strokeStyle = shower ? '#def5ffd1' : '#bedaff8f'
          c.lineWidth = 1
          c.beginPath()
          c.moveTo(a, b)
          c.lineTo(a - 3, b + (shower ? 12 : 9))
          c.stroke()
        } else {
          if (night) this.glow(a, b, 6)
          box(c, a, b, 2.6, 2, night ? '#fff99e' : snow ? '#fff' : '#ffd4d6')
        }
      }
    }
    if (outdoor && g.f.upgrades.includes('bees')) {
      for (let i = 0; i < 5; i++) {
        const u = now / 1000 + i * 22
        const x = pos(12 + i * 3) + Math.sin(u * 0.8) * 42,
          y = pos(18) + Math.cos(u * 1.4) * 29
        oval(c, x, y, 5, 3, '#5e3a22')
        box(c, x - 2, y - 2, 3, 5, '#ffbd26')
        oval(c, x + 1, y - 3, 4, 1.7 + Math.sin(u * 18), '#fffad3d9')
      }
    }
    if (outdoor && g.broken) {
      c.save()
      c.translate(pos(18), pos(21))
      for (const d of [-1, 1]) {
        box(c, d * 34 - 5, -31, 10, 35, '#633625')
        box(c, d * 34 - 3, -29, 6, 31, '#c78245')
        c.save()
        c.translate(d * 34, -27)
        c.rotate(-d * 0.67)
        box(c, d === 1 ? -34 : 0, 0, 34, 8, '#61332c')
        box(c, d === 1 ? -34 : 0, 1, 34, 4, '#e6a463')
        c.restore()
      }
      c.restore()
    }
    if (g.bubble && !sailing && (!g.leg.main || !g.job.line)) {
      const y = py - 62 + Math.sin(now / 420) * 1.6
      oval(c, px, y - 9, 13, 13, '#522e35')
      oval(c, px, y - 10, 12, 12, '#fff4d0')
      box(c, px - 2, y + 1, 4, 3, '#fff4d0')
      this.draw(...sprite(g.leg.icon), px, y - 1, 17, 17)
    }
    const grad = c.createRadialGradient(px, py, Math.min(W, H) * 6, px, py, Math.hypot(W, H) * 17)
    grad.addColorStop(0, '#261b2100')
    grad.addColorStop(1, '#2f142c40')
    c.fillStyle = grad
    c.fillRect(x0 * T - 1, y0 * T - 1, W * T + 3, H * T + 3)
  }
}
