import { useEffect, useMemo, useRef, useState } from 'react'
import { Compass } from 'lucide-react'
import type { Farm } from './farm'
import { View } from './game/view'
import { width, height, ground, hash, landscape, docks, region, type XY } from './game/map'
import { newWorld } from './game/state'
import { iconStyle, type Sheet } from './game/art'
import { autonomous, names } from './game/residents'
import { currentStory } from './game/story'

const unit = 10
const pins: [number, number, Sheet, number, string][] = [
  [16, 15, 'buildings', 0, 'Starling Farm'],
  [44, 7, 'buildings', 5, 'Starlit Mine'],
  [45, 20, 'buildings', 2, 'Bramblewick'],
  [44, 32, 'horizons', 6, 'Landing'],
  [75, 14, 'horizons', 0, 'Rosebank'],
  [96, 11, 'horizons', 3, 'Starwatch'],
  [68, 27, 'horizons', 7, 'Letter Tree'],
  [96, 29, 'horizons', 2, 'Tidepool Bay'],
  [17, 56, 'horizons', 5, 'Honeymead'],
  [46, 56, 'horizons', 4, 'Alder Post'],
  [77, 55, 'horizons', 1, 'Fir Hollow'],
]
const coords = ([x, y]: XY) => ({
  left: ((x + 0.5) / width) * 100 + '%',
  top: ((y + 0.5) / height) * 100 + '%',
})
function drawValley(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!
  c.scale(unit, unit)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const tile = ground(x, y)
      const n = hash(x, y, 8)
      const land = ['#a2c66a', '#aace6e', '#acd274']
      const water = ['#3b98b0', '#3e9db0', '#44a3b4']
      c.fillStyle =
        tile === 'water'
          ? water[Math.floor(n * 3)]
          : tile === 'grass'
            ? land[Math.floor(n * 3)]
            : tile === 'path'
              ? '#f4d585'
              : tile === 'sand'
                ? '#ebc678'
                : '#ac6b3e'
      c.fillRect(x, y, 1, 1)
      if (tile === 'water' && n > 0.88) {
        c.fillStyle = '#98dbd8'
        c.fillRect(x, y + 0.4, 0.85, 0.15)
      }
      if (tile === 'bridge' || tile === 'pier') {
        c.fillStyle = '#e7a963'
        c.fillRect(x, y, 0.84, 0.84)
      }
    }
  for (const t of landscape(newWorld(), 0)) {
    if (!['pine', 'oak', 'cherry', 'apple', 'bush'].includes(t.kind)) continue
    c.fillStyle = '#396f50'
    c.fillRect(t.x - 0.25, t.y, 1.5, 1.1)
    c.fillStyle =
      t.kind === 'cherry'
        ? '#ff8d8d'
        : t.kind === 'apple'
          ? '#8aa53b'
          : t.kind === 'pine'
            ? '#488659'
            : '#6d9e46'
    c.fillRect(t.x - 0.25, t.y - 0.7, 1.5, 1.4)
    c.fillStyle = t.kind === 'pine' ? '#65a46a' : '#91b74f'
    c.fillRect(t.x + 0.1, t.y - 1, 0.85, 0.9)
  }
  c.strokeStyle = '#e0f7d6'
  c.setLineDash([0.6, 0.8])
  c.lineWidth = 0.3
  for (const [x, y] of docks) {
    c.beginPath()
    c.moveTo(x + 0.5, y + 0.5)
    c.lineTo(x + 0.5, 42.5)
    if (x === 96) c.lineTo(48.5, 42.5)
    c.stroke()
  }
  c.setTransform(1, 0, 0, 1, 0, 0)
}
export function Atlas({ farm }: { farm: Farm }) {
  const map = useRef<HTMLCanvasElement>(null),
    pin = useRef<HTMLSpanElement>(null),
    where = useRef<HTMLElement>(null)
  const view = useMemo(() => new View(farm), [farm])
  useEffect(() => {
    drawValley(map.current!)
  }, [])
  const { world: w } = farm
  const [segment, show] = useState(0)
  const leg = view.legs[segment] ?? view.legs[0]
  const name = names[view.actor]
  const route = view.w.room ? [] : [leg.from, ...leg.route]
  useEffect(() => {
    const tick = () => {
      view.sample(Date.now(), 'auto', false)
      show(view.legs.indexOf(view.leg))
      const at: XY = view.w.room === 6 ? [13, 15] : view.w.room ? [44, 6] : [view.px, view.py]
      Object.assign(pin.current!.style, coords(at))
      where.current!.textContent = region(view.w)
    }
    tick()
    const id = setInterval(tick, 120)
    return () => clearInterval(id)
  }, [view])
  return (
    <div className="atlas">
      <div className="atlas-title">
        <Compass size={19} />
        Starling Valley{' '}
        <span>
          {w.stats.crossings || 0} crossings · Day {w.day}
        </span>
      </div>
      <div className="map-scroll">
        <div className="chart">
          <canvas
            width={width * unit}
            height={height * unit}
            ref={map}
            role="img"
            aria-label="Starling Valley map"
          />
          {pins.map(([x, y, sheet, index, name]) => (
            <div key={name} className="map-pin" style={coords([x, y])}>
              <i style={iconStyle(sheet, index)} />
              <b>{name}</b>
            </div>
          ))}
          <em style={coords([16, 37])}>Honey Lake</em>
          <em style={coords([74, 40])}>Lantern Sound</em>
          <svg viewBox={`0 0 ${width} ${height}`} aria-hidden>
            {route.length > 1 && (
              <>
                <polyline
                  points={route.map(([x, y]) => x + 0.5 + ',' + (y + 0.5)).join(' ')}
                  fill="none"
                  stroke="#512844"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                />
                <polyline
                  points={route.map(([x, y]) => x + 0.5 + ',' + (y + 0.5)).join(' ')}
                  fill="none"
                  stroke="#ffd452"
                  strokeWidth=".75"
                  strokeLinejoin="round"
                />
                <circle
                  cx={route.at(-1)![0] + 0.5}
                  cy={route.at(-1)![1] + 0.5}
                  r="1"
                  stroke="#512844"
                  strokeWidth=".45"
                  fill="#ffda63"
                />
              </>
            )}
          </svg>
          <span className="pip-pin" ref={pin} aria-label={name + '’s position'} />
        </div>
      </div>
      <div className="map-caption">
        <i />
        {name} · <strong ref={where} />
        <span>{farm.paused ? 'Farm paused' : leg.label}</span>
      </div>
      <p className="explain">
        {autonomous(farm) ? farm.village?.plan?.beats[0].goal : currentStory(w).story}
      </p>
    </div>
  )
}
