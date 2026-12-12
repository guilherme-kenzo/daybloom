import { useRef, useEffect, useState, useMemo } from 'react'
import { ChevronsRight, Pause, Play, ChevronUp, CloudRain, Snowflake, Sun, Moon } from 'lucide-react'
import { condition, pace, upgrades, type Farm } from './farm'
import { View } from './game/view'
import { Painter, loadArt } from './game/paint'
import { skills, items, people, weather, seasons, seasonsOf, favors } from './game/state'
import { Atlas } from './Atlas'
import { chapters, deliveryFor, correspondents, cargo, currentStory } from './game/story'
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
  place,
  step,
}: {
  view: View
  scene: Data['scene']
  motion: boolean
  step: { current: HTMLSpanElement | null }
  place: { current: HTMLSpanElement | null }
}) {
  const caption = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState(false)
  const settings = useRef({ view, scene, motion })
  settings.current = { view, scene, motion }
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
      const { view, scene, motion } = settings.current
      const run = motion && !reduced.matches && !!pace(view.f)
      if (
        prevView !== view ||
        prevScene !== scene ||
        prevMotion !== run ||
        prev === -1 ||
        (run && ts - prev >= 1000 / 30)
      ) {
        painter.game = view
        const now = view.sample(Date.now(), scene, run)
        try {
          painter.paint(now)
          if (caption.current) caption.current.hidden = !(view.bubble && view.job.line && !view.broken)
          const name = region(view.w)
          const { job, f } = view
          const enRoute =
            job.walk > 3200 && !job.boat && f.elapsed + (Date.now() - f.last) * pace(f) < job.walk
          const target = region({ ...f.world, x: job.tile[0], y: job.tile[1] })
          const label = f.paused
            ? 'Farm paused'
            : view.broken
              ? 'Gate needs repair'
              : enRoute && name !== target
                ? 'On the way to ' + target
                : job.label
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
  collapse: () => void
  pause: () => void
  journal: () => void
  atlas: () => void
  bonus: string
}
export function FarmView({ data, collapse, pause, journal, atlas, bonus }: Props) {
  const { farm } = data
  const view = useMemo(() => new View(farm), [farm])
  const w = farm.world
  const place = useRef<HTMLSpanElement>(null),
    step = useRef<HTMLSpanElement>(null)
  const tale = currentStory(w)
  const { weeds, broken } = condition(farm)
  const activity = farm.paused ? 'Farm paused' : broken ? 'Gate needs repair' : view.job.label
  const Sky =
    weather(w.day) === 'Rain'
      ? CloudRain
      : weather(w.day) === 'Snow'
        ? Snowflake
        : data.scene === 'sunset' || (data.scene === 'auto' && w.time >= 1080)
          ? Moon
          : Sun
  return (
    <section className="farm" aria-label="Farm">
      <Valley step={step} place={place} view={view} scene={data.scene} motion={data.motion} />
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
        <button className="glass square" onClick={collapse} title="Hide farm" aria-label="Hide farm">
          <ChevronUp size={20} />
        </button>
      </div>
      <button className="hud glass almanac" onClick={atlas} title="Open valley map">
        <Sky size={15} />
        {seasons[seasonsOf(w.day)]} {((w.day - 1) % 7) + 1}
        <span ref={place} />
      </button>
      {(weeds > 0 || broken) && (
        <div className="hud glass wear">
          {broken ? 'Gate broken' : 'Weeds spreading'} · Start a task to help Pip
        </div>
      )}
      <button className="hud glass activity" onClick={journal} title="Open farm journal">
        <span
          className="online"
          style={{ background: weeds ? '#ffb761' : farm.paused ? '#ccc' : undefined }}
        />
        <span className="act-lines">
          <small>{w.completedDay === w.day ? 'Lantern Night' : tale.name}</small>
          <span ref={step}>{activity}</span>
        </span>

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
function Item({ id }: { id: number }) {
  const [sheet, index] = sprite(id)
  return <span className="pack-icon" style={iconStyle(sheet, index)} />
}
export function Journal({
  farm,
  buy,
  showMap,
}: {
  farm: Farm
  buy: (id: string) => void
  showMap: boolean
}) {
  const [tab, changeTab] = useState(showMap ? 4 : 0)
  const w = farm.world
  const chapter = chapters[w.chapter]
  const delivery = deliveryFor(w)
  const letters = w.stats.letters || 0
  const { delivered: showReply, story: tale, name: title } = currentStory(w)
  const activity = useMemo(() => new View(farm).job.label, [farm])
  return (
    <div className="journal">
      <div className="farm-tabs">
        {['Overview', 'Backpack', 'Neighbors', 'Diary', 'Map', 'Letters'].map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => changeTab(i)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 4 && <Atlas farm={farm} />}
      {tab === 5 && (
        <>
          <div className="atlas-title">
            The night post
            <span>
              {Math.min(letters, cargo.length)} of {cargo.length} letters
            </span>
          </div>
          {letters === 0 && (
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
          {w.chapter === 0 && (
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
              {condition(farm).broken ? 'Gate needs repair' : farm.paused ? 'Farm paused' : activity}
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
          <p className="explain">
            Pip handles every quest, trade and upgrade. Starting a task adds 5 XP and 0.25× speed.
            Finishing one adds 25 XP, 15 coins, 3 seeds and 0.5× speed. Each task earns rewards once.
            Speed caps at 4×.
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
        </>
      )}
      {tab === 1 && (
        <>
          <h3>
            Day {w.day} · {seasons[seasonsOf(w.day)]} {((w.day - 1) % 7) + 1} · {weather(w.day)}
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
      {tab === 2 &&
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
      {tab === 2 && letters > 0 && (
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
