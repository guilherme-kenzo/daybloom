import { width, height, ground, hash } from './map'
export const T = 32
type C = CanvasRenderingContext2D
export const grass = [
  ['#91ca51', '#85c349', '#75b542', '#b5dc58', '#609b38', '#528837'],
  ['#79bf48', '#6eb440', '#5ba936', '#a0d557', '#478d3c', '#488035'],
  ['#d8b64c', '#d2a641', '#cc9533', '#eed251', '#ae702b', '#986139'],
  ['#e1f3f6', '#d1eaf2', '#c6e0ef', '#f6ffff', '#accada', '#92b6cc'],
]
export function box(c: C, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color
  c.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h))
}
export function oval(c: C, x: number, y: number, w: number, h: number, color: string) {
  c.beginPath()
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}
export function turf(c: C, x: number, y: number, pal: string[], v: number) {
  for (let i = 0; i < 4; i++) {
    const a = x + i * 2,
      b = y + Math.round(Math.sin(v * 7 + i * 5) * 1.5)
    box(c, a, b, 2, 2, pal[4])
    box(c, a - 1, b - 2, 2, 3, i % 2 ? pal[3] : pal[2])
  }
}
function bloom(c: C, x: number, y: number, v: number) {
  const col = v < 0.33 ? '#ffeb67' : v < 0.58 ? '#ffb2d6' : v < 0.78 ? '#fffdeb' : '#ffd07d'
  box(c, x, y, 1, 4, '#4f853c')
  box(c, x + 1, y + 2, 2, 1, '#b5df59')
  box(c, x - 2, y - 1, 5, 2, col)
  box(c, x - 1, y - 2, 3, 4, col)
  box(c, x, y, 1, 1, '#ed822d')
}
// Stream small patches around the camera. A season change never has to
// rasterize the entire coast on the main thread before the first frame.
const chunk = 8
const g = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => ground(x, y)))
const patches = new Map<string, HTMLCanvasElement>()
export function paintGround(c: C, season: number, x0: number, y0: number, w: number, h: number) {
  for (let y = Math.floor(y0 / chunk) * chunk; y < y0 + h + 0.1 && y < height; y += chunk)
    for (let x = Math.floor(x0 / chunk) * chunk; x < x0 + w + 0.1 && x < width; x += chunk) {
      const key = season + ',' + x + ',' + y
      let surface = patches.get(key)
      if (!surface) surface = terrain(season, x, y)
      patches.delete(key)
      patches.set(key, surface)
      if (patches.size > 80) patches.delete(patches.keys().next().value!)
      c.drawImage(surface, x * T, y * T)
    }
}
function terrain(season: number, left: number, top: number) {
  const surface = document.createElement('canvas')
  surface.width = surface.height = chunk * T + 2
  const w = left + chunk,
    h = top + chunk
  const c = surface.getContext('2d')!
  c.translate(-left * T, -top * T)
  const pal = grass[season]
  const land = (x: number, y: number) => g[Math.round(y)]?.[Math.round(x)] || 'grass'
  // Blended tile borders are built once, at a fixed pixel scale.
  for (let y = top * T; y < h * T + 2; y += 2)
    for (let x = left * T; x < w * T + 2; x += 2) {
      const n = hash(x, y),
        a = x / T - 0.5,
        b = y / T - 0.5
      const u = a + 0.08 * Math.sin(y * 0.105) + 0.035 * Math.sin(y * 0.26) + 0.06 * n
      const v = b + 0.068 * Math.sin(x * 0.128) + 0.043 * Math.sin(x * 0.39) + 0.055 * n
      const type = land(u, v)
      const edge = (s: string, d: number) =>
        land(u + d, v) !== s || land(u - d, v) !== s || land(u, v + d) !== s || land(u, v - d) !== s
      const patch =
        Math.sin(x * 0.042 + y * 0.018) +
        Math.cos(y * 0.062 - x * 0.016) +
        Math.cos(x * 0.021 - y * 0.012) +
        n * 0.75
      let col = pal[patch > 0.9 ? 0 : patch > -0.8 ? 1 : 2]
      if (type === 'path' || type === 'sand') {
        col =
          type === 'sand'
            ? '#eec474'
            : edge(type, 0.075)
              ? '#d79950'
              : edge(type, 0.16)
                ? '#e8b260'
                : patch > 1
                  ? '#f7cf81'
                  : '#f1c577'
        if (n < 0.023) col = '#e0a454'
      } else if (type === 'water') {
        col = edge('water', 0.07)
          ? '#915d3f'
          : edge('water', 0.14)
            ? '#bc8552'
            : edge('water', 0.22)
              ? '#bdedd5'
              : edge('water', 0.38)
                ? '#55c6c1'
                : edge('water', 0.7)
                  ? '#35b2c1'
                  : patch < -0.55
                    ? '#1788ae'
                    : '#229dbe'
      } else if (type === 'grass' && edge('grass', 0.075)) col = pal[4]
      box(c, x, y, 2, 2, col)
    }
  for (let y = top; y < h; y++)
    for (let x = left; x < w; x++) {
      const X = x * T,
        Y = y * T,
        n = hash(x, y),
        type = g[y][x]
      if (type === 'grass') {
        const inYard = x >= 11 && x <= 25 && y >= 18 && y <= 21
        for (let i = 0; i < 20; i++) {
          const px = X + hash(i + x, y, 3) * 30,
            py = Y + hash(y, i + x, 4) * 30
          if (i < 3) turf(c, px, py, pal, n + i)
          else if (i < 14) box(c, px, py, (i % 3) + 1, 1, i % 2 ? pal[3] : pal[2])
          else if (!inYard && n > 0.78) bloom(c, px, py, hash(x, i))
        }
      } else if (type === 'path' || type === 'sand') {
        for (let i = 0; i < 15; i++) {
          const px = X + hash(x + i, y, 5) * 28,
            py = Y + hash(y + i, x, 4) * 28
          box(c, px, py, 2 + (i % 3), 1, '#ffe39c')
          if (i % 3 === 1) box(c, px, py + 1, 3, 2, '#d6984f')
        }
        if (n > 0.78) {
          box(c, X + 12, Y + 15, 12, 5, '#d9944a')
          box(c, X + 13, Y + 14, 10, 4, '#ffe1a1')
        }
      } else if (type === 'water') {
        for (let i = 0; i < 4; i++)
          box(c, X + hash(y, x + i) * 24, Y + hash(x, y + i) * 29, i * 2 + 2, 1, '#6de0d6')
        if (n > 0.92 && (x < 40 || y < 34)) {
          oval(c, X + 20, Y + 20, 9, 5, '#197e78')
          oval(c, X + 20, Y + 18, 9, 5, '#80bb45')
          bloom(c, X + 21, Y + 13, n * 0.5)
        }
      } else {
        const vertical = type === 'pier'
        for (let i = 0; i < 4; i++) {
          const x1 = X + (vertical ? 0 : i * 8),
            y1 = Y + (vertical ? i * 8 : 0)
          box(c, x1, y1, vertical ? 32 : 8, vertical ? 8 : 32, '#7b4829')
          box(c, x1, y1, vertical ? 32 : 7, vertical ? 7 : 32, i % 2 ? '#c48244' : '#d9954b')
          box(c, x1 + 1, y1 + 1, vertical ? 30 : 2, vertical ? 2 : 30, '#f1b466')
        }
        if (!vertical && (y % 40 === 16 || y % 40 === 18)) {
          box(c, X, Y + (y % 40 === 18 ? 25 : 0), 32, 7, '#61372a')
          box(c, X, Y + (y % 40 === 18 ? 25 : 0), 32, 3, '#efa14f')
          box(c, X, Y + (y % 40 === 18 ? 19 : -6), 7, 13, '#87432a')
          box(c, X, Y + (y % 40 === 18 ? 19 : -6), 7, 4, '#ffe39a')
        }
      }
    }
  return surface
}
