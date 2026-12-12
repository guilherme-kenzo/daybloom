import { memo, useEffect, useRef, type CSSProperties } from 'react'
import { ChevronsRight, Maximize2, Minimize2, Pause, Play, ChevronUp } from 'lucide-react'
import { activities, condition, neighbor, pace, STEP, upgrades, type Farm } from './farm'
import type { Data } from './model'
import { pixels, type PixelName } from './pixels'
export function Pixel({
  name,
  size = 24,
  className = '',
}: {
  name: PixelName
  size?: number | string
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size }}
      className={'pixel ' + className}
      dangerouslySetInnerHTML={{ __html: pixels[name] }}
    />
  )
}
const path = [
  [48, 80],
  [65, 81],
  [39, 91],
  [53, 70],
  [74, 87],
  [74, 87],
  [60, 69],
  [46, 82],
]
const sparkles = Array.from({ length: 34 }, (_, i) => ({
  left: ((i * 41) % 98) + '%',
  top: (i < 10 ? 3 : 38) + ((i * 17) % (i < 10 ? 20 : 53)) + '%',
  animationDuration: 3 + (i % 5) + 's',
  animationDelay: -(i % 7) + 's',
}))
// Only picked plots are painted over. Each plant returns as a shoot before it matures.
const Harvest = memo(function Harvest({ turn, sunset }: { turn: number; sunset: boolean }) {
  if (turn < 2) return null
  const growing = turn === 7
  return (
    <div className={'plots ' + (sunset ? 'warm' : '')}>
      {[0, 1].map((row) => {
        if (row && turn < 4) return null
        return [0, 1, 2, 3].map((i) => {
          const x = row ? 47.1 + 2.685 * (i + 1) : 44.95 + 3.18 * (i + 5)
          return (
            <div
              className="picked"
              key={row + '-' + i}
              style={{
                left: x + '%',
                top: row ? '63.05%' : '76.45%',
                width: row ? '2.68%' : '3.18%',
                height: row ? '7.8%' : '7.2%',
              }}
            >
              {growing && <Pixel name="bud" size="75%" />}
            </div>
          )
        })
      })}
    </div>
  )
})
const World = memo(function World({
  farm,
  motion,
  sunset,
}: {
  farm: Farm
  motion: boolean
  sunset: boolean
}) {
  const player = useRef<HTMLDivElement>(null)
  const { weeds, broken } = condition(farm)
  const turn = farm.turn
  const speed = pace(farm)
  const home = path[turn],
    from = path[(turn + path.length - 1) % path.length]
  const visit = turn === 4 || turn === 5
  const watering = turn === 0 || turn === 7
  const animal = turn === 2
  useEffect(() => {
    let frame = 0
    let last = 0
    function render(ts: number) {
      const el = player.current
      if (el && ts - last > 40) {
        const elapsed = farm.elapsed + (Date.now() - farm.last) * speed
        const progress = motion ? Math.min(1, elapsed / (STEP * 0.38)) : 1
        const x = from[0] + (home[0] - from[0]) * progress
        const y = from[1] + (home[1] - from[1]) * progress
        el.style.left = x + '%'
        el.style.top = y + '%'
        el.classList.toggle('walking', progress < 1 && speed > 0)
        el.classList.toggle('left', progress < 1 ? from[0] > home[0] : animal)
        last = ts
        if (progress === 1 || !speed) return
      }
      frame = requestAnimationFrame(render)
    }
    render(performance.now() + 50)
    return () => cancelAnimationFrame(frame)
  }, [farm, motion, home, from, animal, speed])
  return (
    <div
      className={'world ' + (!motion ? 'still ' : '') + (!speed ? 'frozen' : '')}
      style={{ '--speed': speed || 1 } as CSSProperties}
    >
      <img
        className="land"
        src={sunset ? '/art/sunset.png' : '/art/valley.png'}
        draggable={false}
        alt="Pip’s farm in the valley"
      />
      <Harvest turn={turn} sunset={sunset} />
      <div className="smoke">
        {[0, 1, 2].map((i) => (
          <i key={i} style={{ animationDelay: -i * 2 + 's' }} />
        ))}
      </div>
      {sparkles.map((s, i) => (
        <i key={i} className={i < 10 ? 'twinkle' : 'firefly'} style={s} />
      ))}
      {Array.from({ length: weeds * 3 }, (_, i) => (
        <div
          key={i}
          className="weed"
          style={{ left: 47 + ((i * 7) % 26) + '%', top: 60 + ((i * 17) % 22) + '%' }}
        >
          <Pixel name="weeds" size="100%" />
        </div>
      ))}
      {broken && (
        <div className="gate">
          <span />
          <span />
        </div>
      )}
      <div className="critter hen">
        <Pixel name="chicken" size="100%" />
      </div>
      <div className="critter chick">
        <Pixel name="chicken" size="100%" />
      </div>
      {farm.upgrades.includes('cat') && (
        <div className="critter cat">
          <Pixel name="cat" size="100%" />
        </div>
      )}
      {farm.upgrades.includes('hen') && (
        <div className="critter gold">
          <Pixel name="golden" size="100%" />
        </div>
      )}
      {farm.upgrades.includes('bees') &&
        [0, 1, 2].map((i) => (
          <div key={i} className="bee" style={{ animationDelay: -i * 3 + 's' }}>
            <Pixel name="bee" size="100%" />
          </div>
        ))}
      {visit && (
        <div className="character bea">
          <Pixel name={neighbor(farm).sprite} size="100%" />
          <Pixel name={turn === 4 ? 'coin' : 'heart'} className="hover-icon" size="40%" />
        </div>
      )}
      {turn === 5 && !broken && <div className="speech">{neighbor(farm).line}</div>}
      <div ref={player} className="character pip" style={{ left: home[0] + '%', top: home[1] + '%' }}>
        <div className="actor">
          <Pixel name="farmer" size="100%" />
          {watering && (
            <div className="tool">
              <Pixel name="can" size="100%" />
              {[0, 1, 2, 3].map((i) => (
                <i key={i} style={{ animationDelay: -i * 0.15 + 's' }} />
              ))}
            </div>
          )}
          {!watering && (
            <Pixel
              name={broken ? 'weeds' : turn === 5 || animal ? 'heart' : turn === 6 ? 'sprout' : 'carrot'}
              className="hover-icon"
              size="40%"
            />
          )}
        </div>
      </div>
    </div>
  )
})
type Props = {
  data: Data
  expanded: boolean
  collapse: () => void
  expand: () => void
  pause: () => void
  journal: () => void
  bonus: string
}
export function FarmView({ data, expanded, collapse, expand, pause, journal, bonus }: Props) {
  const { farm } = data
  const hour = new Date(farm.last).getHours()
  const sunset = data.scene === 'auto' ? hour < 6 || hour >= 18 : data.scene === 'sunset'
  const { weeds, broken } = condition(farm)
  const activity = farm.paused
    ? 'Farm paused'
    : broken
      ? 'Gate needs repair'
      : activities[farm.turn].replace('Bea', neighbor(farm).name)
  return (
    <section className={'farm ' + (expanded ? 'expanded' : '')} aria-label="Farm">
      <World farm={farm} motion={data.motion} sunset={sunset} />
      <div className="hud top-left">
        <button
          className="glass level"
          onClick={journal}
          title={'Farm journal · ' + (farm.xp % 100) + '/100 XP'}
        >
          <Pixel name="star" size={20} /> Lv. {Math.floor(farm.xp / 100) + 1}
          <span className="xp">
            <i style={{ width: (farm.xp % 100) + '%' }} />
          </span>
        </button>
        <button className="glass coins" onClick={journal} title="Farm shop">
          <Pixel name="coin" size={20} />
          {farm.coins.toLocaleString()}
        </button>
      </div>
      <div className="hud top-right">
        <button
          className="glass square"
          onClick={pause}
          aria-label={farm.paused ? 'Resume farm' : 'Pause farm'}
          title={farm.paused ? 'Resume farm' : 'Pause farm'}
        >
          {farm.paused ? (
            <Play size={16} fill="currentColor" />
          ) : (
            <Pause size={16} fill="currentColor" />
          )}
        </button>
        <button
          className="glass play-valley"
          onClick={expand}
          title={expanded ? 'Back to tasks' : 'Expand farm'}
          aria-label={expanded ? 'Back to tasks' : 'Expand farm'}
        >
          {expanded ? (
            <Minimize2 size={17} />
          ) : (
            <>
              <Maximize2 size={15} /> Play valley
            </>
          )}
        </button>
        {!expanded && (
          <button className="glass square" onClick={collapse} title="Hide farm" aria-label="Hide farm">
            <ChevronUp size={20} />
          </button>
        )}
      </div>
      <button className="hud glass activity" onClick={journal} title="Open farm journal">
        <span
          className="online"
          style={{ background: weeds ? '#ffb761' : farm.paused ? '#ccc' : undefined }}
        />
        {activity}
        {!farm.paused && !broken && '...'}
        <span className="multiplier">
          <ChevronsRight size={17} />
          {pace(farm)}×
        </span>
      </button>
      {bonus && (
        <div className="reward" key={bonus}>
          {bonus}
        </div>
      )}
    </section>
  )
}
export function Journal({ farm, buy }: { farm: Farm; buy: (id: string) => void }) {
  return (
    <div className="journal">
      <div className="journal-stats">
        <span>
          <Pixel name="star" size={18} />
          {farm.xp} XP
        </span>
        <span>
          <Pixel name="coin" size={18} />
          {farm.coins} coins
        </span>
        <span>
          <Pixel name="carrot" size={18} />
          {farm.crops} crops
        </span>
        <span>
          <Pixel name="heart" size={17} />
          {farm.friendship} visits
        </span>
      </div>
      <p className="explain">
        Pip tends the garden and trades with Bea, Ollie and Maple. Start a task for +5 XP and +0.25×
        speed. Finish one for +25 XP, 15 coins and +0.5× speed, up to 4×. Each task earns rewards once.
      </p>
      <p className="explain">
        Weeds slow the farm after two idle hours. After a day, the gate breaks. Start or finish a new
        task to clear the weeds and repair the gate. Pause the farm to take a break.
      </p>
      <h3>Farm shop</h3>
      {upgrades.map((item, i) => {
        const owned = farm.upgrades.includes(item.id)
        return (
          <div className="shop-row" key={item.id}>
            <Pixel name={(['cat', 'bee', 'golden'] as const)[i]} size={31} />
            <div>
              <strong>{item.name}</strong>
              <small>{item.effect}</small>
            </div>
            <button
              className="subtle"
              disabled={owned || farm.coins < item.price}
              onClick={() => buy(item.id)}
            >
              {owned ? (
                'Owned'
              ) : (
                <>
                  <Pixel name="coin" size={16} />
                  {item.price}
                </>
              )}
            </button>
          </div>
        )
      })}
      <h3>Recent activity</h3>
      {farm.log.map((l, i) => (
        <div className="log" key={l.at + '-' + i}>
          <time title={new Date(l.at).toLocaleString()}>
            {new Date(l.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
          </time>
          {l.text}
        </div>
      ))}
    </div>
  )
}
