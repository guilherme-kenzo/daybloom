import { useRef, type ReactNode, type PointerEvent } from 'react'
import { CalendarPlus, Check, ChevronRight, RotateCcw } from 'lucide-react'
import { day, labelDate, statuses, statusNames, type Data, type Task } from './model'

export function SwipeRow({
  task,
  save,
  children,
}: {
  task: Task
  save: (task: Task) => void
  children: ReactNode
}) {
  const gesture = useRef<{ x: number; y: number; id: number } | null>(null)
  const ignoreClick = useRef(false)
  const done = task.status === 'done'
  const tomorrow = day(new Date(), 1)
  const mayDefer = !done && (!task.date || task.date < tomorrow)
  function finish(e: PointerEvent<HTMLDivElement>) {
    const start = gesture.current
    if (!start || start.id !== e.pointerId) return
    gesture.current = null
    const row = e.currentTarget
    row.style.removeProperty('--offset-x')
    delete row.dataset.direction
    delete row.dataset.armed
    // Touch browsers can coalesce the last move into the lift event.
    const x = e.clientX - start.x
    if (e.type !== 'pointerup' || Math.abs(x) < 82 || Math.abs(x) < Math.abs(e.clientY - start.y) * 1.5)
      return
    ignoreClick.current = true
    if (x > 0) save({ ...task, status: done ? 'todo' : 'done' })
    else if (mayDefer) save({ ...task, date: tomorrow })
  }
  return (
    <div
      className="swipe-row"
      onPointerDown={(e) => {
        if (!e.isPrimary) return
        ignoreClick.current = false
        if (
          e.pointerType === 'mouse' ||
          (e.target as Element).closest('.touch-grip,.picker,.more,.status')
        )
          return
        gesture.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
      }}
      onPointerMove={(e) => {
        const start = gesture.current
        if (!start || start.id !== e.pointerId) return
        const dx = e.clientX - start.x,
          dy = e.clientY - start.y
        if (!ignoreClick.current) {
          if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
            gesture.current = null
            return
          }
          if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.5) return
          ignoreClick.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
        }
        const x = Math.min(112, Math.max(mayDefer ? -112 : 0, dx))
        e.currentTarget.dataset.direction = x >= 0 ? 'right' : 'left'
        e.currentTarget.dataset.armed = String(Math.abs(x) >= 82)
        e.currentTarget.style.setProperty('--offset-x', x + 'px')
      }}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={(e) => {
        if (e.target === e.currentTarget) finish(e)
      }}
      onClickCapture={(e) => {
        if (ignoreClick.current && e.detail) {
          e.preventDefault()
          e.stopPropagation()
          ignoreClick.current = false
        }
      }}
    >
      <span className="swipe-hint" aria-hidden="true">
        {done ? <RotateCcw /> : <Check />}
        {done ? 'Reopen' : 'Done'}
      </span>
      {mayDefer && (
        <span className="swipe-hint later" aria-hidden="true">
          <CalendarPlus />
          Tomorrow
        </span>
      )}
      {children}
    </div>
  )
}

export function BoardTabs({
  tasks,
  selected,
  jump,
}: {
  tasks: Task[]
  selected: number
  jump: (index: number) => void
}) {
  return (
    <div role="group" aria-label="Board columns" className="column-tabs">
      {statuses.map((s, i) => (
        <button key={s} aria-pressed={i === selected} onClick={() => jump(i)}>
          {statusNames[s]} <b>{tasks.filter((t) => t.status === s).length}</b>
        </button>
      ))}
    </div>
  )
}

export function Ahead({
  data,
  today,
  choose,
}: {
  data: Data
  today: string
  choose: (date: string) => void
}) {
  const dates = Array.from(
    new Set([
      ...Object.keys(data.goals).filter((d) => data.goals[d]),
      ...data.tasks.filter((t) => t.status !== 'done').map((t) => t.date),
    ]),
  )
    .filter((d) => d > today)
    .sort()
    .slice(0, 3)
  if (!dates.length) return null
  return (
    <section className="ahead" aria-label="Coming up">
      <h3>Coming up</h3>
      {dates.map((d) => {
        const planned = data.tasks
          .filter((t) => t.date === d && t.status !== 'done')
          .sort((a, b) => (a.time || '24').localeCompare(b.time || '24'))
        return (
          <button key={d} onClick={() => choose(d)}>
            <div className="ahead-day">
              <span>{new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })}</span>
              {Number(d.slice(-2))}
            </div>
            <span>
              <strong>{d === day(new Date(today + 'T12:00:00'), 1) ? 'Tomorrow' : labelDate(d)}</strong>
              <small>{data.goals[d] || planned[0]?.title}</small>
            </span>
            {planned.length > 1 && <b>{planned.length}</b>}
            <ChevronRight size={17} />
          </button>
        )
      })}
    </section>
  )
}
