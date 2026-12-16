import { ReturnPages, type useReturnJournal } from './ReturnJournal'
import { autonomous, names } from './game/residents'
import { Village, VillageLink, VillageRoster } from './Village'
import type { VillageStatus } from './useVillage'
import { quote } from './game/village'
import { useRef, useEffect, useState, useMemo } from 'react'
import {
  Maximize,
  Minimize,
  Radio,
  Pause,
  Play,
  ChevronUp,
  CloudRain,
  Snowflake,
  Sun,
  Moon,
} from 'lucide-react'
import { rank, upgrades, type Farm } from './farm'
import { gardenWeather, spells, farmSky, GARDEN_COST, borderName } from './game/garden'
import { View } from './game/view'
import { Painter, loadArt } from './game/paint'
import { skills, items, people, seasons, seasonsOf, favors } from './game/state'
import { Atlas } from './Atlas'
import { birds, farmYear, sighting, betweenTrips } from './game/wildlife'
import { chapters, deliveryFor, correspondents, cargo, currentStory, letterFor } from './game/story'
import { region } from './game/map'
import { sprite, iconStyle } from './game/art'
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

function Valley({
  view,
  scene,
  motion,
  idle,
  place,
  step,
}: {
  view: View
  scene: Data['scene']
  motion: boolean
  idle: boolean
  step: { current: HTMLSpanElement | null }
  place: { current: HTMLSpanElement | null }
}) {
  const caption = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState(false)
  const settings = useRef({ view, scene, motion, idle })
  settings.current = { view, scene, motion, idle }
  useEffect(() => {
    let frame = 0,
      dead = false,
      prev = -1,
      prevView: View | undefined,
      prevScene = '',
      prevMotion = false
    const el = canvas.current!
    const painter = new Painter(el, settings.current.view)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const render = (ts: number) => {
      if (dead) return
      const { view, scene, motion, idle } = settings.current
      const run = motion && !reduced.matches && !view.f.paused
      if (
        prevView !== view ||
        prevScene !== scene ||
        prevMotion !== run ||
        prev === -1 ||
        (run && ts - prev >= 1000 / (idle ? 8 : 30))
      ) {
        painter.game = view
        const now = view.sample(Date.now(), scene, run)
        try {
          painter.paint(now)
          if (!prevView) el.dataset.painted = 'true'
          if (caption.current) {
            const beats = view.f.village?.plan?.beats
            if (beats && view.bubble) {
              const t = Math.max(
                0,
                view.f.elapsed + (view.f.paused ? 0 : Date.now() - view.f.last) - view.job.walk,
              )
              const line = quote(beats[Math.floor(t / 14000) % beats.length])
              if (caption.current.textContent !== line) caption.current.textContent = line
            }
            caption.current.hidden = !(view.bubble && view.job.line && view.leg.main)
          }
          const name = region(view.w)
          const { job, f } = view
          const enRoute = view.leg === view.legs[0] && !job.boat && view.walking
          const target = region({ ...view.w, x: job.tile[0], y: job.tile[1] })
          const label = f.paused
            ? 'Farm paused'
            : enRoute && name !== target
              ? 'On the way to ' + target
              : view.leg.label
          if (step.current && step.current.textContent !== label) step.current.textContent = label
          if (place.current && place.current.textContent !== name) place.current.textContent = name
        } catch {
          setError(true)
          return
        }
        prev = ts
        prevView = view
        prevScene = scene
        prevMotion = run
      }
      frame = requestAnimationFrame(render)
    }
    const resize = new ResizeObserver(() => {
      prev = -1
    })
    resize.observe(el)
    void loadArt()
      .then(() => {
        if (!dead) frame = requestAnimationFrame(render)
      })
      .catch(() => setError(true))
    return () => {
      dead = true
      resize.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])
  return (
    <>
      <canvas
        ref={canvas}
        className="valley-view"
        aria-label="Starling Valley"
        role="img"
        data-scene={scene}
        data-room={view.w.room}
        data-turn={view.f.turn}
      />
      <div ref={caption} className="valley-line" hidden>
        {view.job.line}
      </div>
      {error && (
        <div className="scene-error">Couldn’t load the valley art. Your farm is still running.</div>
      )}
    </>
  )
}
type Props = {
  data: Data
  expand: () => void
  radio: () => void
  full?: boolean
  idle: boolean
  covered: boolean
  collapse: () => void
  pause: () => void
  journal: () => void
  atlas: () => void
  bloom: number
}
export function FarmView({
  data,
  idle,
  covered,
  full,
  expand,
  radio,
  collapse,
  pause,
  journal,
  atlas,
  bloom,
}: Props) {
  const { farm } = data
  const view = useMemo(() => new View(farm), [farm])
  const w = farm.world
  const place = useRef<HTMLSpanElement>(null),
    step = useRef<HTMLSpanElement>(null)
  const tale = currentStory(w)
  const { level, earned, needed } = rank(farm)
  const spell = gardenWeather(farm)
  const activity = farm.paused ? 'Farm paused' : view.job.label
  const Sky =
    view.sky === 'Rain'
      ? CloudRain
      : view.sky === 'Snow'
        ? Snowflake
        : data.scene === 'sunset' || (data.scene === 'auto' && w.time >= 1080)
          ? Moon
          : Sun
  return (
    <section className="farm" aria-label="Farm" data-presence={idle ? 'idle' : 'active'}>
      <Valley
        idle={idle}
        step={step}
        place={place}
        view={view}
        scene={data.scene}
        motion={data.motion && !covered}
      />
      <div className="hud top-left">
        <button
          className="glass level"
          onClick={journal}
          title={'Farm journal · ' + earned + '/' + needed + ' XP'}
        >
          <Pixel name="star" size={20} /> Lv. {level}
          <span className="xp">
            <i style={{ width: (100 * earned) / needed + '%' }} />
          </span>
        </button>
        <button className="glass coins" onClick={journal} title="Farm shop">
          <Pixel name="coin" size={20} />
          {farm.coins.toLocaleString()}
        </button>
      </div>
      <div className="hud top-right">
        {full !== undefined && (
          <>
            <button aria-label="Radio" className="glass square" onClick={radio}>
              <Radio size={17} />
            </button>
            <button
              aria-label={full ? 'Exit full screen' : 'Expand farm'}
              className="glass square"
              onClick={expand}
            >
              {full ? <Minimize size={16} /> : <Maximize size={16} />}
            </button>
          </>
        )}
        {spell && (
          <button className="glass garden-weather" onClick={journal} title={spells[spell].detail}>
            <Pixel name={spell === 'shower' ? 'can' : spell === 'bloom' ? 'bee' : 'sprout'} size={19} />
            {spells[spell].name}
          </button>
        )}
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
        <button className="glass square" onClick={collapse} title="Hide farm" aria-label="Hide farm">
          <ChevronUp size={20} />
        </button>
      </div>
      <button className="hud glass almanac" onClick={atlas} title="Open valley map">
        <Sky size={15} />
        {seasons[seasonsOf(w.day)]} {((w.day - 1) % 7) + 1}
        <span ref={place} />
      </button>
      <button className="hud glass activity" onClick={journal} title="Open farm journal">
        <span
          className="online"
          style={{ background: farm.paused ? '#ccc' : idle ? '#eaba76' : undefined }}
        />
        <span className="act-lines">
          <small>
            {autonomous(farm)
              ? (idle ? 'Idle · ' : '') +
                names[view.actor] +
                ' · ' +
                (farm.village?.plan?.beats[0].goal || 'Living stories')
              : idle
                ? 'Idle · ' + tale.name
                : w.completedDay === w.day
                  ? 'Lantern Night'
                  : betweenTrips(w)
                    ? 'A day in the valley'
                    : tale.name}
          </small>
          <span ref={step}>{activity}</span>
        </span>
      </button>
      {!!bloom && spell && (
        <div className={'reward' + (data.motion ? '' : ' still')} key={bloom} role="status">
          <span className="bud">
            <Pixel name="sprout" size={26} />
            <Pixel name="heart" size={13} />
          </span>
          {farm.paused ? 'Your garden is ready when you are' : spells[spell].line}
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
    </section>
  )
}
function Item({ id }: { id: number }) {
  const [sheet, index] = sprite(id)
  return <span className="pack-icon" style={iconStyle(sheet, index)} />
}
export function Journal({
  village,
  visits,
  diary,
  farm,
  buy,
  showMap,
}: {
  village: VillageStatus
  farm: Farm
  buy: (id: string) => void
  visits: ReturnType<typeof useReturnJournal>
  diary: boolean
  showMap: boolean
}) {
  const [tab, changeTab] = useState(showMap ? 4 : diary ? 3 : 0)
  const w = farm.world
  const living = autonomous(farm)
  const chapter = chapters[w.chapter]
  const delivery = deliveryFor(w)
  const { level, earned, needed } = rank(farm)
  const letters = w.stats.letters || 0
  const recent = Array.from({ length: Math.min(4, Math.max(0, letters - cargo.length)) }, (_, i) =>
    letterFor(w, letters - i),
  )
  const spell = gardenWeather(farm)
  const newest = w.stats.borders ? w.stats['border' + ((w.stats.borders - 1) % 4)] : undefined
  const { delivered: showReply, story: tale, name: title } = currentStory(w)
  const activity = useMemo(() => new View(farm).job.label, [farm])
  return (
    <div className="journal">
      <div className="farm-tabs">
        {['Overview', 'Backpack', 'Neighbors', 'Diary', 'Map', 'Letters'].map((t, i) => (
          <button
            key={t}
            aria-pressed={tab === i}
            onClick={() => {
              if (i === 3) visits.dismiss()
              changeTab(i)
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === 4 && <Atlas farm={farm} />}
      {tab === 5 && (
        <>
          {recent.length > 0 && (
            <>
              <div className="atlas-title">
                Recent mail <span>{letters.toLocaleString()} letters received</span>
              </div>
              {recent.map((d, i) => (
                <article className="letter" key={letters - i}>
                  <div>
                    <strong>{d.name}</strong>
                    <small>
                      {correspondents[d.author].name} · {d.destination}
                    </small>
                    <p>{d.reply}</p>
                  </div>
                  <i style={iconStyle('horizons', 12 + d.author)} />
                </article>
              ))}
            </>
          )}
          <div className="atlas-title">
            The night post
            <span>
              {Math.min(letters, cargo.length)} of {cargo.length} letters
            </span>
          </div>
          {living && (
            <p className="explain">
              The night post is a classic story. New letters appear in Neighbors → Memory book.
            </p>
          )}
          {!living && letters === 0 && (
            <p className="explain">
              After Lantern Night, Pip will carry mail between the two shores. The first letters from
              each stop will stay here.
            </p>
          )}
          {cargo
            .slice(0, letters)
            .reverse()
            .map((d) => (
              <article className="letter" key={d.name}>
                <div>
                  <strong>{d.name}</strong>
                  <small>
                    {correspondents[d.author].name} · {d.destination}
                  </small>
                  <p>{d.reply}</p>
                </div>
                <i style={iconStyle('horizons', 12 + d.author)} />
              </article>
            ))}
          <h3>Gran’s route</h3>
          {!living && w.chapter === 0 && (
            <p className="explain">Pip’s first clue is tucked away at the farm well.</p>
          )}
          {chapters.slice(0, w.chapter).map((ch) => (
            <details key={ch.name} className="memory">
              <summary>{ch.name}</summary>
              <p>{ch.story}</p>
              <p>{ch.ending}</p>
            </details>
          ))}
        </>
      )}
      {tab === 0 && (
        <>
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
          {!living && betweenTrips(w) && (
            <div className="local-day">
              <Pixel name="bud" size={22} />
              <div>
                <strong>A day in the valley</strong>
                <p>
                  {w.stats.sketch === w.day
                    ? 'Pip tucked a new sketch into the diary.'
                    : 'After market, Pip will take the sketchbook to ' +
                      sighting(w.day, w.chapter === 8).place +
                      '.'}
                </p>
              </div>
            </div>
          )}
          <VillageLink farm={farm} open={() => changeTab(2)} />
          {living ? (
            <VillageRoster farm={farm} />
          ) : (
            <div className="story-card">
              <div className="story-heading">
                <Item id={chapter ? 31 : 29} />
                <div>
                  <small>
                    {chapter
                      ? 'Chapter ' + (w.chapter + 1) + ' of ' + chapters.length
                      : 'Ferry route · ' + (w.stats.shipments || 0) + ' shipments'}
                  </small>
                  <strong>{title}</strong>
                </div>
              </div>
              <p>{tale}</p>
              <div className="story-action">
                <i className="online" />
                {farm.paused ? 'Farm paused' : activity}
              </div>
              {chapter ? (
                chapter.goals.map(([id, name, total]) => (
                  <div key={id} className="story-line">
                    <span>{name}</span>
                    <strong>
                      {Math.min(w.stats[id] || 0, total)} / {total}
                    </strong>
                  </div>
                ))
              ) : showReply ? (
                <div className="story-line">
                  <span>{title}</span>
                  <strong>Delivered</strong>
                </div>
              ) : w.stats.parcel ? (
                <>
                  {['Packed at Bramble Market', delivery.errand, delivery.action].map((v, i) => (
                    <div key={i} className="story-line">
                      <span>{v}</span>
                      <strong>{i === 0 || (i === 1 && w.stats.errand) ? '✓' : '·'}</strong>
                    </div>
                  ))}
                </>
              ) : (
                delivery.cost.map(([id, total]) => (
                  <div className="story-line" key={id}>
                    <span>{items[id]}</span>
                    <strong>
                      {Math.min(w.bag[id], total)} / {total}
                    </strong>
                  </div>
                ))
              )}
            </div>
          )}
          <div className="garden-note">
            <Pixel name={spell === 'shower' ? 'can' : 'sprout'} size={30} />
            <div>
              <strong>{spell ? spells[spell].name : 'A little help for the garden'}</strong>
              <p>
                {spell && spells[spell].detail + ' '}Finishing a new task helps the garden for 20
                minutes. Another one renews that time.
              </p>
            </div>
          </div>
          <p className="explain">
            Level {level} · {earned} of {needed} XP. Pip earns 1 XP for each craft practiced that day
            {living ? '.' : ', 2 XP at bedtime and 3 XP for finishing a chapter.'}
          </p>
          {!living && (w.chapter === 8 || w.stats.borders || w.stats.gardenFund) ? (
            <>
              <h3>Village garden</h3>
              <p className="explain">
                Once Pip has 1,500 coins for supplies and companions, extra earnings go toward planting
                seasonal flowers along the farm path.
              </p>
              <div className="story-line">
                <span>
                  {newest !== undefined
                    ? borderName(newest) + ' · ' + w.stats.borders.toLocaleString() + ' beds planted'
                    : 'First flower bed'}
                </span>
                <strong>
                  {w.stats.gardenFund >= GARDEN_COST
                    ? 'Ready to plant'
                    : (w.stats.gardenFund || 0).toLocaleString() +
                      ' / ' +
                      GARDEN_COST.toLocaleString() +
                      ' coins'}
                </strong>
              </div>
            </>
          ) : null}
          {!living && (
            <>
              {' '}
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
            </>
          )}
        </>
      )}
      {tab === 1 && (
        <>
          <h3>
            Year {farmYear(w.day)} · {seasons[seasonsOf(w.day)]} {((w.day - 1) % 7) + 1} ·{' '}
            {farmSky(farm)}
          </h3>
          <p className="explain">
            Pip has {w.energy} energy, {w.water} watering charges, {w.hens} hens and {w.cows} cows.
          </p>
          <div className="pack-grid">
            {w.bag.map((qty, id) =>
              qty > 0 ? (
                <div key={id}>
                  <Item id={id} />
                  {items[id]}
                  <b>{qty}</b>
                </div>
              ) : null,
            )}
          </div>
          <h3>Seeds</h3>
          <div className="pack-grid">
            {w.seeds.map((qty, i) => (
              <div key={i}>
                <Item id={5 + i} />
                {items[5 + i]}
                <b>{qty}</b>
              </div>
            ))}
          </div>
          <h3>Skills</h3>
          {skills.map((s, i) => (
            <div className="story-line" key={s}>
              {s} · Lv. {1 + Math.floor(w.skills[i] / 25)}
              <span>{w.skills[i]} XP</span>
            </div>
          ))}
          {w.perks.length > 0 && (
            <>
              <h3>Equipment</h3>
              <p className="explain">{w.perks.join(' · ')}</p>
            </>
          )}
        </>
      )}
      {tab === 2 && <Village farm={farm} service={village} />}
      {tab === 2 &&
        !living &&
        people.map((p, i) => (
          <div key={p.name} className="neighbor-row">
            <span className="neighbor-art" style={iconStyle('people', 12 + i)} />
            <div>
              <strong>
                {p.name} · {p.job}
              </strong>
              <p>
                {w.bonds[i]} friendship · {w.requests[i]} deliveries · Loves{' '}
                {items[p.likes].toLowerCase()}
              </p>
              <small>
                {w.bonds[i] >= 10 ? 'Unlocked' : 'At 10 friendship'} · {favors[i]}
              </small>
            </div>
          </div>
        ))}
      {tab === 2 && !living && letters > 0 && (
        <>
          <h3>Across the sound</h3>
          {correspondents.map((p, i) =>
            w.stats['mail' + i] ? (
              <div key={p.name} className="neighbor-row">
                <span className="neighbor-art" style={iconStyle('horizons', 12 + i)} />
                <div>
                  <strong>
                    {p.name} · {p.job}
                  </strong>
                  <p>“{p.line}”</p>
                  <small>Letters exchanged · {w.stats['mail' + i]}</small>
                </div>
              </div>
            ) : null,
          )}
        </>
      )}
      {tab === 3 && (
        <>
          <ReturnPages pages={visits.pages} idle={visits.idle} />
          {w.stats.sketches > 0 && (
            <>
              <div className="atlas-title">
                Pip’s sketchbook{' '}
                <span>
                  Year {farmYear(w.day)} · {w.stats.sketches.toLocaleString()} sketches
                </span>
              </div>
              <div className="sketches">
                {birds
                  .map(([name, crown, breast, note], i) => ({
                    name,
                    crown,
                    breast,
                    note,
                    day: w.stats['bird' + i] || 0,
                  }))
                  .filter((b) => b.day)
                  .sort((a, b) => b.day - a.day)
                  .map((b) => (
                    <article className="sketch" key={b.name}>
                      <svg aria-hidden viewBox="0 0 32 27" shapeRendering="crispEdges">
                        <path fill="#584237" d="M1 23h30v2H1zM12 19h2v4h-2zM19 19h2v4h-2z" />
                        <path fill={b.breast} d="M7 11h18v7h-3v3H11v-3H7z" />
                        <path fill={b.crown} d="M2 9h6V8h8V4h3V2h6v2h2v7h-8v4h-5v2H8v-3H2z" />
                        <path fill="#291f36" d="M22 5h3v3h-3z" />
                        <path fill="#f39d35" d="M27 8h4v3h-4z" />
                      </svg>
                      <div>
                        <strong>{b.name}</strong>
                        <small>
                          {seasons[seasonsOf(b.day)]} {1 + ((b.day - 1) % 7)} · Year {farmYear(b.day)}
                        </small>
                        <p>{b.note}</p>
                      </div>
                    </article>
                  ))}
              </div>
            </>
          )}
          <h3>Valley news</h3>
          {w.history.slice(0, 8).map((text, i) => (
            <div className="log" key={i}>
              {text}
            </div>
          ))}
          <h3>Recent activity</h3>
          {farm.log.map((l, i) => (
            <div className="log" key={l.at + '-' + i}>
              <time title={new Date(l.at).toLocaleString()}>
                {new Date(l.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
              </time>
              {l.text}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
