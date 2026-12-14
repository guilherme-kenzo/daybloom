import { useEffect, useLayoutEffect, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Ellipsis, Plus, Sparkles, Sun } from 'lucide-react'
import { android, invoke, touchLayout } from './bridge'
import { day, labelDate, type Data } from './model'

export function useTouchLayout() {
  const [mobile, set] = useState(touchLayout)
  useEffect(() => {
    const update = () => set(touchLayout())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  // Hide the desktop navigation before the first frame with the mobile dock.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('mobile', mobile)
  }, [mobile])
  return mobile
}

export function Dock({
  view,
  go,
  add,
  pip,
  more,
  offline,
  update,
}: {
  view: string
  go: (id: string) => void
  add: () => void
  pip: () => void
  more: () => void
  offline: boolean
  update: boolean
}) {
  return (
    <nav className="dock" aria-label="Main">
      <button aria-current={view === 'today' ? 'page' : undefined} onClick={() => go('today')}>
        <Sun />
        Today
      </button>
      <button aria-current={view === 'upcoming' ? 'page' : undefined} onClick={() => go('upcoming')}>
        <CalendarDays />
        Upcoming
      </button>
      <button aria-label="New task" onClick={add}>
        <Plus />
      </button>
      <button onClick={pip}>
        <Sparkles />
        Ask Pip
      </button>
      <button aria-current={!['today', 'upcoming'].includes(view) ? 'page' : undefined} onClick={more}>
        <Ellipsis />
        More{offline ? <i className="sync-dot offline" /> : update && <i className="update-dot" />}
      </button>
    </nav>
  )
}
export function Calendar({
  selected,
  choose,
  data,
  today,
}: {
  selected: string
  choose: (date: string) => void
  data: Data
  today: string
}) {
  const [start, shift] = useState(() => selected || day(new Date(), 1))
  const first = new Date(start + 'T12:00:00')
  const offset = (n: number) => day(first, n)
  const jump = (d: string) => {
    if (d) {
      shift(d)
      choose(d)
    }
  }
  return (
    <section className="calendar-strip" aria-label="Planner">
      <div>
        <button aria-pressed={!selected} onClick={() => choose('')}>
          All upcoming
        </button>
        <button aria-label="Previous week" onClick={() => jump(offset(-7))}>
          <ChevronLeft />
        </button>
        <label>
          {labelDate(start)} – {labelDate(offset(6))}
          <input
            type="date"
            aria-label="Jump to date"
            value={selected || start}
            onChange={(e) => jump(e.target.value)}
          />
        </label>
        <button aria-label="Next week" onClick={() => jump(offset(7))}>
          <ChevronRight />
        </button>
      </div>
      <div>
        {Array.from({ length: 7 }, (_, i) => {
          const date = offset(i)
          const scheduled =
            !!data.goals[date] || data.tasks.some((t) => t.date === date && t.status !== 'done')
          return (
            <button
              key={date}
              aria-label={labelDate(date, true)}
              aria-pressed={date === selected}
              aria-current={today === date ? 'date' : undefined}
              onClick={() => choose(selected === date ? '' : date)}
            >
              {new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })}
              <b>{Number(date.slice(-2))}</b>
              <i className={scheduled ? 'scheduled' : ''} />
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function Reminders() {
  const [enabled, set] = useState(false),
    [denied, warn] = useState(false)
  useEffect(() => {
    if (android) void invoke<boolean>('reminders').then(set)
  }, [])
  return (
    <label className="setting-row">
      <span>
        Task reminders
        <small>
          {denied
            ? 'Allow notifications in Android settings.'
            : 'Notify me when a scheduled task is due. Android may delay reminders in battery saver.'}
        </small>
      </span>
      <input
        type="checkbox"
        checked={enabled}
        onChange={async (e) => {
          const on = e.target.checked
          const value = await invoke<boolean>('reminders_set', { on })
          set(value)
          warn(on && !value)
        }}
      />
    </label>
  )
}
