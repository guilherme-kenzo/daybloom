import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  CloudRain,
  HelpCircle,
  Map as MapIcon,
  Menu,
  Moon,
  Music2,
  Pause,
  Play,
  ScrollText,
  Snowflake,
  Sun,
  Zap,
} from 'lucide-react'
import { condition, pace, type Farm } from '../farm'
import { Game } from './play'
import { loadArt, Painter } from './paint'
import { Art, Gold, Item, Meter, Windows } from './Windows'
import {
  chapterReady,
  chapters,
  crops,
  icons,
  maxWater,
  seasons,
  seasonsOf,
  tools,
  toolHints,
  weather,
} from './state'
import './game.css'

interface Props {
  farm: Farm
  save: (farm: Farm) => void
  back: () => void
  radio: () => void
  motion: boolean
}
export function FarmGame({ farm, save, back, radio, motion }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [g] = useState(() => new Game(farm))
  const [failure, error] = useState('')
  const [loaded, loadedArt] = useState(false)
  const [, rerender] = useState(0)
  const [questOpen, setQuestOpen] = useState(true)
  const [tip, tooltip] = useState('')
  const scene = g.scene,
    w = g.w,
    f = g.f
  const saveRef = useRef(save)
  saveRef.current = save
  const exitRef = useRef(back)
  exitRef.current = back
  const motionRef = useRef(motion)
  motionRef.current = motion
  function leave() {
    g.update(true)
    exitRef.current()
  }
  useEffect(() => {
    const surface = canvas.current!,
      painter = new Painter(surface, g)
    let frame = 0,
      t = 0,
      disconnected = false,
      ctx: AudioContext | undefined
    g.sound = (tone) => {
      if (!ctx || ctx.state !== 'running') return
      const gain = ctx.createGain(),
        osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = tone
      gain.gain.value = 0.038
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.21)
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.23)
    }
    function audio() {
      if (!w.sound) return
      try {
        ctx ??= new AudioContext()
        if (ctx.state === 'suspended') void ctx.resume()
      } catch {
        /* Audio is optional. */
      }
    }
    g.onChangeScene = () => {
      tooltip('')
      g.hover = undefined
    }
    g.update = (persist) => {
      if (disconnected) return
      rerender((n) => n + 1)
      if (persist) saveRef.current(structuredClone(g.f))
    }
    let lastInput = -Infinity
    const activity = () => {
      lastInput = performance.now()
    }
    const loop = (now: number) => {
      if (disconnected) return
      if (g.auto || g.keys.size || g.moving || g.path.length) lastInput = now
      const waiting = !g.scene && now - lastInput > 120000
      const fps = waiting ? 12 : g.scene ? 15 : motionRef.current ? 50 : 30
      if (now - t >= 1000 / fps) {
        try {
          if (waiting) g.idle(now)
          else g.tick(now)
          painter.paint(now)
          t = now
        } catch (e) {
          error(String(e))
          return
        }
      }
      frame = requestAnimationFrame(loop)
    }
    void loadArt()
      .then(() => {
        if (!disconnected) {
          loadedArt(true)
          g.update(true)
          frame = requestAnimationFrame(loop)
        }
      })
      .catch((e) => error(String(e)))
    const movement: Record<string, string> = {
      s: '0',
      arrowdown: '0',
      d: '1',
      arrowright: '1',
      w: '2',
      arrowup: '2',
      a: '3',
      arrowleft: '3',
    }
    const keydown = (e: KeyboardEvent) => {
      if (e.metaKey || e.altKey || e.ctrlKey || e.target instanceof HTMLInputElement) return
      if (e.target instanceof HTMLElement && e.target.closest('aside') && e.key === ' ') return
      const k = e.key.toLowerCase()
      if (k === 'escape') {
        e.preventDefault()
        g.show(g.scene ? null : 'pause')
        return
      }
      if (k === 'tab') {
        if (!g.scene) {
          e.preventDefault()
          leave()
        }
        return
      }
      if (g.scene) {
        if (k === ' ' && g.scene === 'fish') {
          e.preventDefault()
          if (!e.repeat) g.reel()
        }
        return
      }
      if (e.repeat && !movement[k]) return
      if (movement[k]) {
        e.preventDefault()
        g.auto = false
        g.pendingUse = false
        g.target = undefined
        g.path = []
        g.hover = undefined
        tooltip('')
        g.keys.add(movement[k])
        return
      }
      audio()
      if (k === ' ' || k === 'e') {
        e.preventDefault()
        g.keyboardAction()
      }
      if (k === 'm') g.show('map')
      if (k === 'b') g.show('pack')
      if (k === 'j') g.show('journal')
      if (k === 'p') g.toggleAuto()
      if (k === 'h' || k === '?') g.show('guide')
      if (/^[1-7]$/.test(k)) {
        if (k === '4') g.show('seeds')
        else g.select(+k - 1)
      }
    }
    const keyup = (e: KeyboardEvent) => {
      g.keys.delete(movement[e.key.toLowerCase()])
    }
    const stop = () => {
      g.keys.clear()
      g.update(true)
    }
    const hover = (e: PointerEvent) => {
      if (g.scene) return
      const hit = painter.pick(e)
      g.hover = hit
      tooltip(g.describe(hit))
    }
    const clear = () => {
      g.hover = undefined
      tooltip('')
    }
    const click = (e: PointerEvent) => {
      if (g.scene || e.button !== 0) return
      audio()
      surface.focus()
      g.auto = false
      g.aim(painter.pick(e))
      clear()
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      painter.zoom = Math.min(1.55, Math.max(0.78, painter.zoom - e.deltaY * 0.0015))
      clear()
    }
    window.addEventListener('pointerdown', activity, true)
    window.addEventListener('keydown', activity, true)
    surface.addEventListener('pointerdown', click)
    surface.addEventListener('pointermove', hover)
    surface.addEventListener('pointerleave', clear)
    surface.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    window.addEventListener('blur', stop)
    window.addEventListener('pagehide', stop)
    return () => {
      disconnected = true
      cancelAnimationFrame(frame)
      void ctx?.close()
      window.removeEventListener('pointerdown', activity, true)
      window.removeEventListener('keydown', activity, true)
      surface.removeEventListener('pointerdown', click)
      surface.removeEventListener('pointermove', hover)
      surface.removeEventListener('pointerleave', clear)
      surface.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', stop)
      window.removeEventListener('pagehide', stop)
    }
  }, [g, w])
  const chapter = chapters[w.chapter],
    goal = chapter?.goals.find(([id, , n]) => (w.stats[id] || 0) < n)
  const sky = weather(w.day),
    Sky = w.time >= 1110 ? Moon : sky === 'Rain' ? CloudRain : sky === 'Snow' ? Snowflake : Sun
  const status = condition(f)
  const label = g.placing
    ? 'Place decoration'
    : g.auto
      ? 'Pip is tending the valley'
      : tip || (g.selected === 3 ? crops[w.seed].name + ' seeds · plant a row' : toolHints[g.selected])
  return (
    <section className={'valley ' + (w.room ? 'indoor' : '')} aria-label="Starling Valley">
      <canvas
        tabIndex={0}
        aria-label="Playable valley. Click to walk or interact. Press H for controls."
        ref={canvas}
      />
      {failure ? (
        <div className="v-loading">
          Couldn’t draw the valley. {failure}
          <button onClick={leave}>Back to tasks</button>
        </div>
      ) : (
        !loaded && <div className="v-loading">Opening the valley…</div>
      )}
      <div className="v-corner v-left">
        <button className="paper profile" onClick={() => g.show('pack')} title="Open backpack (B)">
          <div className="portrait">
            <Art sheet="people" i={0} size={54} />
          </div>
          <div className="v-grow">
            <div className="v-profile-name">
              Pip <small>Lv. {Math.floor(f.xp / 100) + 1}</small>
              <span>
                <Zap size={13} fill="#f7b534" />
                {w.energy}
              </span>
            </div>
            <Meter value={w.energy} max={g.energy} />
            <div className="v-water">
              <Meter value={w.water} max={maxWater(w)} />
            </div>
          </div>
        </button>
        {chapter && (
          <div className="quest-pin">
            <button
              className="pin-head"
              aria-label="Toggle tracked quest"
              onClick={() => setQuestOpen(!questOpen)}
            >
              <ScrollText size={18} />
              {chapter.name}
              <ChevronDown size={15} style={{ transform: questOpen ? '' : 'rotate(-90deg)' }} />
            </button>
            {questOpen && (
              <button className="pin-next" onClick={() => g.show('journal')}>
                {chapterReady(w) ? (
                  <>
                    <Check size={15} />
                    Claim your reward
                  </>
                ) : (
                  goal && (
                    <>
                      {goal[1]}{' '}
                      <b>
                        {w.stats[goal[0]] || 0}/{goal[2]}
                      </b>
                    </>
                  )
                )}
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="v-region">
        <span>✦</span>
        {g.title}
        <span>✦</span>
      </div>
      <div className="v-corner v-right">
        <button className="paper calendar" onClick={() => g.show('guide')} title="Field guide (H)">
          <div className="v-sky">
            <Sky size={30} fill="#ffe683" strokeWidth={2.5} />
          </div>
          <div>
            <b>
              {seasons[seasonsOf(w.day)]} {((w.day - 1) % 7) + 1}
            </b>
            <small>{g.hour}</small>
          </div>
        </button>
        <button className="paper purse" onClick={() => g.show('pack')}>
          <Gold n={f.coins} />
        </button>
        <div className="v-rail">
          <button
            className="paper"
            onClick={() => g.show('map')}
            aria-label="Valley map"
            title="Valley map (M)"
          >
            <MapIcon />
          </button>
          <button
            className="paper"
            onClick={() => g.show('journal')}
            aria-label="Quest journal"
            title="Quest journal (J)"
          >
            <BookOpen />
            {chapterReady(w) && <i />}
          </button>
          <button className="paper" onClick={radio} aria-label="Lo-fi radio" title="Lo-fi radio">
            <Music2 />
          </button>
          <button
            className="paper"
            onClick={() => g.show('guide')}
            title="Field guide (H)"
            aria-label="Field guide"
          >
            <HelpCircle />
          </button>
        </div>
      </div>
      <div className="v-bottom">
        <button
          className="paper planner"
          aria-label="Back to tasks"
          title="Back to tasks (Tab)"
          onClick={leave}
        >
          <Menu size={18} />
          <span>Planner</span>
        </button>
        <div className="belt">
          <div className="tool-tip">{label}</div>
          <div className="wood">
            {tools.map((name, i) => (
              <button
                aria-label={name}
                key={i}
                className={'slot ' + (g.selected === i && !g.placing ? 'active' : '')}
                title={name + ' (' + (i + 1) + ')'}
                onClick={() => {
                  if (i === 3) g.show('seeds')
                  else g.select(i)
                }}
              >
                <small>{i + 1}</small>
                <Item id={icons[i]} size={36} />
                {i === 3 && <b>{w.seeds[w.seed]}</b>}
              </button>
            ))}
            <button
              className="slot bag"
              onClick={() => g.show('pack')}
              aria-label="Backpack"
              title="Backpack (B)"
            >
              <small>B</small>
              <Item id={19} size={37} />
            </button>
          </div>
        </div>
        <button
          className={'paper auto ' + (g.auto ? 'active' : '')}
          onClick={() => g.toggleAuto()}
          title="Automatic farming (P)"
          aria-label={g.auto ? 'Stop auto play' : 'Auto play'}
        >
          {g.auto ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}{' '}
          <span>{g.auto ? 'Pause' : 'Auto'}</span> {pace(f)}×
        </button>
      </div>
      {w.mine > 0 && !scene && (
        <div className="v-meta">
          Rocks {Math.min(3, w.stats['dug' + w.room] || 0)}/3 ·{' '}
          {w.stats['chest' + w.room] ? 'Fragment found' : 'Find the chest'}
        </div>
      )}
      {status.weeds > 0 && !w.room && !scene && (
        <div className="v-meta">
          {status.broken ? 'The gate broke' : 'Weeds are spreading'} · Finish a task to help Pip
        </div>
      )}
      <Windows g={g} />
      {g.notice && (
        <div className="v-notice" role="status">
          {g.notice}
        </div>
      )}
    </section>
  )
}
