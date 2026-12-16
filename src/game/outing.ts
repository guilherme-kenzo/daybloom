import type { Farm } from '../farm'
import type { Job } from './autoplay'
import { Grid, hash, type XY, type Kind } from './map'
import { point, ready } from './state'

// Small, unhurried stops near the work site. Each route is reversible and
// ends exactly where the job commits. Stops never grant items or XP.
type Stop = { tile: XY; label: string; icon: number }
type Leg = Stop & { from: XY; route: XY[]; start: number; walk: number; end: number; main: boolean }
const landmarks: Partial<Record<Kind, [string, number]>> = {
  barn: ['Checking the hay rack', 8],
  bush: ['Looking for berry blossoms', 14],
  house: ['Setting a basket on the porch', 19],
  well: ['Checking the well rope', 1],
  apple: ['Checking the orchard', 23],
  cherry: ['Listening for starlings', 24],
  market: ['Reading the market board', 19],
  bakery: ['Watching the loaves rise', 16],
  mill: ['Checking the grain sacks', 8],
  beacon: ['Wiping the lantern glass', 29],
  sign: ['Reading the trail signs', 19],
  lamp: ['Checking the wick', 29],
  pine: ['Looking for pine cones', 10],
  oak: ['Watching the leaves turn', 23],
  rail: ['Checking a fence post', 10],
  rock: ['Testing the stone', 11],
  ore: ['Following a seam of crystal', 12],
  ladder: ['Checking the rungs', 10],
  bench: ['Putting the tools away', 0],
  stove: ['Warming up by the stove', 16],
  chest: ['Sorting supplies', 19],
  table: ['Setting the table', 27],
  lanternTree: ['Checking the letter box', 19],
  shoal: ['Watching the tide', 33],
  observatory: ['Looking through the telescope', 31],
  school: ['Watching the schoolyard', 19],
  apiary: ['Checking the hives', 30],
}
export function outing(f: Farm, job: Job, map: Grid) {
  const w = f.world
  const origin: XY = [w.x, w.y]
  const at = job.route.at(-1) ?? origin
  const first: Leg = { ...job, from: origin, start: 0, end: job.duration, main: true }
  if (f.village?.enabled || job.boat || job.duration - job.walk < 40_000) return [first]
  const near = (x: number, y: number) =>
    Math.hypot(x - at[0], y - at[1]) <= (w.room ? 8 : 7) && (x !== job.tile[0] || y !== job.tile[1])
  const stops: Stop[] = []
  for (const { kind, x, y } of map.list) {
    const info = landmarks[kind]
    if (info && near(x, y)) stops.push({ tile: [x, y], label: info[0], icon: info[1] })
  }
  if (!w.room)
    for (const [k, p] of Object.entries(w.plots)) {
      const tile = point(k)
      if (!near(...tile)) continue
      if (p.crop < 0) stops.push({ tile, label: 'Loosening the soil', icon: 0 })
      else if (ready(p)) stops.push({ tile, label: 'Checking for ripe produce', icon: p.crop + 5 })
      else
        stops.push({
          tile,
          label: p.wet ? 'Looking for new shoots' : 'Testing the soil',
          icon: p.wet ? 23 : 1,
        })
    }
  const score = ({ tile: [x, y] }: Stop) => hash(x, y, f.turn + 1)
  stops.sort((a, b) => score(a) - score(b))
  const route: Leg[] = [first]
  let from = at
  for (const stop of stops) {
    if (route.length >= (job.tool === 6 ? 3 : 5)) break
    if (route.some((l) => l.label === stop.label)) continue
    const walk = map.route(from, stop.tile, 1.45)
    if (!walk || walk.length < 2 || walk.length > 11) continue
    route.push({ ...stop, from, route: walk, walk: walk.length * 440, start: 0, end: 0, main: false })
    from = walk.at(-1)!
  }
  if (route.length === 1) return route
  const back = map.route(from, at, 0)
  if (!back || back.length > 16) return [first]
  route.push({ ...first, from, route: back, walk: back.length * 440 })
  const rest = job.duration - route.reduce((n, segment) => n + segment.walk, 0)
  let t = 0
  for (const leg of route) {
    leg.start = t
    t += leg.walk + Math.floor(rest / route.length)
    leg.end = t
  }
  route[route.length - 1].end = job.duration
  return route
}
