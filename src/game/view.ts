import { condition, type Farm } from '../farm'
import { autonomous, focus, residents } from './residents'
import { Grid, landscape, thing, townsfolk, type XY } from './map'
import { Routine, facing, type Job } from './autoplay'
import { outing } from './outing'
import { farmSky } from './garden'

// The renderer samples the saved job clock. It never commits a second
// simulation. Local stops, the map and the main trip all use the same path.
export class View {
  w
  map
  job: Job
  legs
  leg
  sky
  px: number
  py: number
  moving = false
  walking = false
  swing = 0
  lastTool = 0
  impact: XY = [0, 0]
  fishing = false
  bubble = false
  broken: boolean
  light = 420
  villagers
  actor: number
  constructor(public f: Farm) {
    this.w = structuredClone(f.world)
    this.actor = focus(f)
    if (autonomous(f)) {
      const people = residents(f)
      const { x, y, room } = people[this.actor]
      Object.assign(this.w, { x, y, room })
      this.villagers = people.flatMap((p, i) =>
        i === this.actor || p.room !== room ? [] : [thing('villager', p.x, p.y, i ? i - 1 : 8)],
      )
    } else this.villagers = townsfolk(this.w)
    this.broken = condition(f).broken
    this.map = new Grid(this.w.room, landscape(this.w, condition(f).weeds))
    this.px = this.w.x
    this.py = this.w.y
    this.sky = farmSky(f)
    this.job = new Routine(f).plan()
    this.legs = outing({ ...f, world: this.w }, this.job, this.map)
    this.leg = this.legs[0]
  }
  sample(clock: number, theme: 'auto' | 'day' | 'sunset', motion: boolean) {
    const w = this.w,
      j = this.job
    const elapsed = Math.min(
      j.duration,
      this.f.elapsed + (this.f.paused ? 0 : Math.max(0, clock - this.f.last)),
    )
    const leg = (this.leg = this.legs.find((l) => elapsed < l.end) ?? this.legs.at(-1)!)
    const at = leg.walk ? Math.min(1, (elapsed - leg.start) / leg.walk) : 1
    const pos = at * leg.route.length,
      i = Math.floor(pos)
    const [x, y] = leg.route[i - 1] ?? leg.from
    const [a, b] = leg.route[i] ?? [x, y]
    this.px = x + (a - x) * (pos - i)
    this.py = y + (b - y) * (pos - i)
    this.walking = at < 1
    this.moving = this.walking && motion
    w.x = Math.round(this.px)
    w.y = Math.round(this.py)
    w.facing = this.walking ? facing(x, y, a, b) : facing(x, y, ...leg.tile)
    const working = elapsed - leg.start - leg.walk
    const beat = working % 14_000
    this.bubble = working > 350 && beat < (leg.main && j.line ? 11000 : 4750) && elapsed < leg.end - 160
    this.fishing = leg.main && working > 0 && j.tool === 6
    this.impact = leg.tile
    this.lastTool = leg.main ? j.tool : 0
    const now = motion ? (w.stats.played || 0) + elapsed + 10000 : 10000
    this.swing =
      motion && working > 0 && this.lastTool && beat < (this.fishing ? 500 : 3800)
        ? now - (beat % 1650)
        : 0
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
