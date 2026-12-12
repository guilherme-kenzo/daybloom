import { condition, pace, type Farm } from '../farm'
import { Grid, landscape, townsfolk, type XY } from './map'
import { Routine, facing, type Job } from './autoplay'

// The renderer samples the same job clock used by advance(). It never writes
// to planner state, listens for gameplay input, or commits a second simulation.
export class View {
  w
  map
  job: Job
  px: number
  py: number
  moving = false
  swing = 0
  lastTool = 0
  impact: XY = [0, 0]
  fishing = false
  bubble = false
  broken: boolean
  light = 420
  villagers
  constructor(public f: Farm) {
    this.w = structuredClone(f.world)
    this.broken = condition(f).broken
    // Show the damaged gate without losing the saved location of the trip.
    if (this.broken) Object.assign(this.w, { x: 18, y: 18, room: 0, mine: 0, facing: 0 })
    this.map = new Grid(this.w.room, landscape(this.w, condition(f).weeds))
    this.villagers = townsfolk(this.w)
    this.px = this.w.x
    this.py = this.w.y
    this.job = new Routine(f).plan()
  }
  sample(clock: number, theme: 'auto' | 'day' | 'sunset', motion: boolean) {
    const w = this.w,
      j = this.job
    const elapsed = Math.max(
      0,
      Math.min(j.duration, this.f.elapsed + (clock - this.f.last) * pace(this.f)),
    )
    if (this.broken) {
      this.light = theme === 'sunset' ? 1200 : theme === 'day' ? 750 : w.time
      return 10000
    }
    const at = j.walk ? Math.min(1, elapsed / j.walk) : 1
    const pos = at * j.route.length,
      i = Math.floor(pos)
    const [x, y] = j.route[i - 1] ?? [this.f.world.x, this.f.world.y]
    const [a, b] = j.route[i] ?? [x, y]
    this.px = x + (a - x) * (pos - i)
    this.py = y + (b - y) * (pos - i)
    this.moving = at < 1 && motion
    w.x = Math.round(this.px)
    w.y = Math.round(this.py)
    w.facing = at < 1 ? facing(x, y, a, b) : facing(x, y, ...j.tile)
    const working = elapsed - j.walk
    this.bubble = working > 220 && working < j.duration - j.walk - 120
    this.fishing = this.bubble && j.tool === 6
    this.impact = j.tile
    this.lastTool = j.tool
    const now = motion ? (w.stats.played || 0) + elapsed + 10000 : 10000
    this.swing = motion && working > 0 && j.tool ? now - (working % 1150) : 0
    this.light =
      theme === 'sunset'
        ? 1200
        : theme === 'day'
          ? 750
          : w.completedDay === w.day
            ? 1200
            : w.time + (elapsed / j.duration) * 22
    return now
  }
}
