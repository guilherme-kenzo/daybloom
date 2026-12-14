import { SwipeRow, BoardTabs } from './TouchTasks'
import { touchLayout } from './bridge'
import { createPortal } from 'react-dom'
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import {
  AlignLeft,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Ellipsis,
  GripVertical,
  Pencil,
  Plus,
  Play,
  CalendarPlus,
  Copy,
  Trash2,
  RotateCcw,
  FolderPlus,
  ListFilter,
} from 'lucide-react'
import {
  day,
  fresh,
  forDay,
  labelDate,
  shortTime,
  statusNames,
  statuses,
  type Status,
  type Task,
  type Data,
  type Project,
} from './model'
import { Picker, Priority, priorityOptions, projectOptions } from './Picker'
import { Pixel } from './FarmView'
export function Goal({
  data,
  date,
  today,
  edit,
  filtered,
}: {
  filtered: boolean
  data: Data
  date: string
  today: string
  edit: () => void
}) {
  const tasks = forDay(data.tasks, date, today)
  const done = tasks.filter((t) => t.status === 'done').length
  const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0
  return (
    <button className="goal" onClick={edit}>
      <Pixel name="flag" size={32} />
      <div className="goal-copy">
        <div className="goal-label">
          Daily goal <Pencil size={12} />
        </div>
        <div className="goal-text">{data.goals[date] || 'Set a goal for the day'}</div>
      </div>
      {touchLayout() && (
        <div className="goal-ring" aria-label={done + ' of ' + tasks.length + ' tasks completed'}>
          <svg viewBox="0 0 44 44">
            <circle cx="22" cy="22" r="19" />
            <circle cx="22" cy="22" r="19" pathLength={100} strokeDasharray={percent + ' 100'} />
          </svg>
          {percent === 100 ? (
            <Check size={21} />
          ) : (
            <span>
              {done}
              <em>/</em>
              {tasks.length}
            </span>
          )}
        </div>
      )}
      <div className="daily-progress">
        <div>
          <span>
            {done} of {tasks.length} tasks{filtered ? ' today' : ''}
          </span>
          <strong>{percent}%</strong>
        </div>
        <div className="progress-bar">
          <span style={{ width: percent + '%' }} />
        </div>
      </div>
    </button>
  )
}
type Props = {
  tasks: Task[]
  filtered: boolean
  resetFilters: () => void
  update: (task: Task) => void
  data: Data
  today: string
  view: string
  del: (task: Task) => void
  save: (task: Task) => void
  edit: (t: Task) => void
  create: (s: Status) => void
  move: (id: string, status: Status, before?: string) => void
}
export function ProjectBadge({ project }: { project?: Project }) {
  return project ? (
    <span className="badge" style={{ color: project.color, backgroundColor: project.color + '18' }}>
      <i />
      {project.name}
    </span>
  ) : null
}
export function StatusButton({ task: t, submit }: { task: Task; submit: (t: Task) => void }) {
  return (
    <button
      className={'status ' + t.status}
      title={t.status === 'done' ? 'Reopen task' : 'Complete task'}
      aria-label={(t.status === 'done' ? 'Reopen ' : 'Complete ') + t.title}
      onClick={(e) => {
        e.stopPropagation()
        submit({ ...t, status: t.status === 'done' ? 'todo' : 'done' })
      }}
    >
      <Check size={13} strokeWidth={3.5} />
    </button>
  )
}
function QuickMenu({
  task,
  context,
  anchor,
  close,
}: {
  task: Task
  context: Props
  anchor: HTMLButtonElement
  close: () => void
}) {
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    menu.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    const outside = (e: Event) => {
      const target = e.target as Node
      if (!menu.current?.contains(target) && !anchor.contains(target)) close()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('scroll', outside, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('scroll', outside, true)
      window.removeEventListener('resize', close)
    }
  }, [anchor, close])
  const rect = anchor.getBoundingClientRect()
  const save = (fields: Partial<Task>) => context.save({ ...task, ...fields })
  const starting = task.status === 'todo'
  const position =
    rect.bottom + 242 < window.innerHeight
      ? { top: rect.bottom + 4 }
      : { bottom: window.innerHeight - rect.top + 4 }
  return createPortal(
    <>
      {touchLayout() && (
        <div
          className="actions-shade"
          aria-hidden="true"
          onPointerDown={(e) => {
            e.stopPropagation()
            e.preventDefault()
          }}
          onClick={(e) => {
            e.stopPropagation()
            close()
          }}
        />
      )}
      <div
        ref={menu}
        role="group"
        aria-label={'Actions for ' + task.title}
        onKeyDown={(e) => {
          const buttons = Array.from(menu.current!.querySelectorAll('button'))
          const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
          if (e.key === 'Escape' || e.key === 'Tab') {
            close()
            anchor.focus({ preventScroll: true })
            if (e.key === 'Tab') return
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const step = e.key === 'ArrowDown' ? 1 : -1
            buttons[(current + step + buttons.length) % buttons.length].focus()
          } else return
          e.preventDefault()
          e.stopPropagation()
        }}
        className="popover quick"
        style={{ ...position, left: Math.max(10, rect.right - 195) }}
        onClick={(e) => {
          e.stopPropagation()
          anchor.focus({ preventScroll: true })
          close()
        }}
      >
        {touchLayout() && (
          <div className="quick-heading">
            <strong>{task.title}</strong>
            <small>Hold and drag the {context.data.board ? 'grip' : '•••'} to move</small>
          </div>
        )}
        <button onClick={() => context.edit(task)}>
          <Pencil />
          Edit task
        </button>
        <button onClick={() => save({ status: starting ? 'doing' : 'todo' })}>
          {starting ? <Play /> : <RotateCcw />}
          {starting ? 'Start task' : 'Move to To do'}
        </button>
        {task.status !== 'done' && (
          <>
            {task.date !== context.today && (
              <button onClick={() => save({ date: context.today })}>
                <CalendarDays />
                Move to today
              </button>
            )}
            {task.date !== day(new Date(), 1) && (
              <button onClick={() => save({ date: day(new Date(), 1) })}>
                <CalendarPlus />
                Move to tomorrow
              </button>
            )}
          </>
        )}
        <button
          onClick={() =>
            context.edit({
              ...fresh(context.today, task.project),
              title: task.title,
              notes: task.notes,
              priority: task.priority,
            })
          }
        >
          <Copy />
          Duplicate
        </button>
        <button className="danger" onClick={() => context.del(task)}>
          <Trash2 />
          Delete
        </button>
      </div>
    </>,
    document.body,
  )
}
const levels = priorityOptions()
function Item({
  task: t,
  context,
  drag,
  projects,
}: {
  task: Task
  context: Props
  drag: (id: string) => void
  projects: ReturnType<typeof projectOptions>
}) {
  const { today, view, data, save, edit, move, update } = context
  const project = data.projects.find((p) => p.id === t.project)
  const late = t.date && t.date < today && t.status !== 'done'
  const showDate = t.date && (late || view !== 'today')
  const date = showDate ? (t.date === today ? 'Today' : labelDate(t.date)) : ''
  const wasDrag = useRef(false)
  const phoneRow = touchLayout() && !data.board
  const open = () => edit(t)
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const item = (
    <div
      className={'task ' + t.status}
      data-task={t.id}
      draggable={!touchLayout()}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', t.id)
        e.dataTransfer.effectAllowed = 'move'
        drag(t.id)
      }}
      onDragEnd={() => drag('')}
      onDrop={(e) => {
        e.stopPropagation()
        e.preventDefault()
        move(e.dataTransfer.getData('text/plain'), t.status, t.id)
        drag('')
      }}
      onClick={open}
    >
      <GripVertical size={15} className="grip" />
      {touchLayout() && (
        <button
          className="touch-grip"
          aria-label={(phoneRow ? 'Options for ' : 'Move ') + t.title}
          aria-expanded={!!anchor}
          title={phoneRow ? 'Tap for actions or drag to reorder' : 'Drag to reorder'}
          onClick={(e) => {
            e.stopPropagation()
            if (!wasDrag.current) setAnchor(e.currentTarget)
            wasDrag.current = false
          }}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return
            const handle = e.currentTarget
            const row = handle.parentElement!
            const board = row.closest<HTMLElement>('.board')
            const pane = row.closest<HTMLElement>('.workspace')!
            const area = getComputedStyle(pane).overflowY === 'visible' ? pane.parentElement! : pane
            const startX = e.clientX,
              startY = e.clientY
            let x = startX,
              y = startY,
              frame = 0
            wasDrag.current = false
            handle.setPointerCapture(e.pointerId)
            let target: HTMLElement | null = null
            const hover = () => {
              target?.classList.remove('drop-target')
              const under = document.elementFromPoint(x, y)
              target =
                under?.closest<HTMLElement>('[data-task]') ??
                under?.closest<HTMLElement>('[data-status]') ??
                null
              if (target !== row) target?.classList.add('drop-target')
              row.style.setProperty('--drag-x', x - startX + 'px')
              row.style.setProperty('--drag-y', y - startY + 'px')
              if (board) board.scrollLeft += x < 44 ? -9 : x > innerWidth - 44 ? 9 : 0
              const box = area.getBoundingClientRect()
              area.scrollTop += y < box.top + 45 ? -8 : y > box.bottom - 45 ? 8 : 0
              frame = requestAnimationFrame(hover)
            }
            handle.onpointermove = (event) => {
              x = event.clientX
              y = event.clientY
              if (!wasDrag.current && Math.hypot(x - startX, y - startY) > 6) {
                wasDrag.current = true
                row.classList.add('moving')
                drag(t.id)
                hover()
              }
            }
            handle.onlostpointercapture =
              handle.onpointercancel =
              handle.onpointerup =
                (event) => {
                  cancelAnimationFrame(frame)
                  handle.onpointermove =
                    handle.onlostpointercapture =
                    handle.onpointerup =
                    handle.onpointercancel =
                      null
                  target?.classList.remove('drop-target')
                  row.classList.remove('moving')
                  if (!wasDrag.current) return
                  drag('')
                  const status = target?.closest<HTMLElement>('[data-status]')?.dataset.status as
                    Status | undefined
                  if (status && event.type === 'pointerup') move(t.id, status, target?.dataset.task)
                }
          }}
        >
          {phoneRow ? <Ellipsis size={19} /> : <GripVertical size={17} />}
        </button>
      )}
      <StatusButton task={t} submit={save} />
      <button
        className="task-title"
        onClick={(e) => {
          e.stopPropagation()
          open()
        }}
      >
        {t.title}
        {t.notes && <AlignLeft size={14} />}
      </button>
      <div className="details">
        {(date || t.time) && (
          <span className={'when ' + (late ? 'late' : '')}>
            {date ? <CalendarDays size={13} /> : <Clock3 size={13} />}
            {[date, t.time ? shortTime(t.time) : ''].filter(Boolean).join(' · ')}
          </span>
        )}
        <div className="project-badge">
          <Picker
            className="inline-project"
            label={'Project for ' + t.title}
            value={t.project}
            options={projects}
            onChange={(project) => update({ ...t, project })}
            compact={
              project ? (
                <ProjectBadge project={project} />
              ) : (
                <span className="no-project">
                  <FolderPlus size={14} /> Project
                </span>
              )
            }
          />
        </div>
        <Picker
          className="inline-priority"
          label={'Priority for ' + t.title}
          value={t.priority}
          options={levels}
          onChange={(priority) => update({ ...t, priority })}
          compact={<Priority level={t.priority} />}
        />
        {!phoneRow && (
          <button
            className="icon more"
            aria-expanded={!!anchor}
            aria-label={'Options for ' + t.title}
            onClick={(e) => {
              e.stopPropagation()
              setAnchor(anchor ? null : e.currentTarget)
            }}
          >
            <Ellipsis size={17} />
          </button>
        )}
        {anchor && (
          <QuickMenu task={t} context={context} anchor={anchor} close={() => setAnchor(null)} />
        )}
      </div>
    </div>
  )
  return phoneRow ? (
    <SwipeRow task={t} save={save}>
      {item}
    </SwipeRow>
  ) : (
    item
  )
}
export function TaskList(props: Props) {
  const { data, tasks, create, move } = props
  const projects = useMemo(() => projectOptions(data.projects), [data.projects])
  const [dragId, drag] = useState('')
  const [over, setOver] = useState('')
  const board = useRef<HTMLDivElement>(null)
  const [column, showColumn] = useState(0)
  const tabs = data.board && touchLayout()
  function jump(index: number) {
    const el = board.current
    if (!el) return
    const step =
      el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left
    el.scrollTo({
      left: step * index,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  useEffect(() => {
    showColumn(0)
    board.current?.scrollTo(0, 0)
  }, [props.view, data.board, props.filtered])
  const [closed, toggle] = useState<string[]>([])
  function drop(e: DragEvent, status: Status) {
    e.preventDefault()
    move(e.dataTransfer.getData('text/plain'), status)
    drag('')
  }
  if (!tasks.length && props.filtered)
    return (
      <div className="empty">
        <ListFilter size={25} />
        <h3>No matching tasks</h3>
        <button className="subtle" onClick={props.resetFilters}>
          Clear filters
        </button>
      </div>
    )
  if (!tasks.length && !data.board)
    return (
      <div className="empty">
        <Pixel name="sprout" size={45} />
        <h3>No tasks here</h3>
        <button className="subtle" onClick={() => create('todo')}>
          <Plus size={16} />
          Add a task
        </button>
      </div>
    )
  return (
    <>
      {tabs && <BoardTabs tasks={tasks} selected={column} jump={jump} />}
      <div
        ref={board}
        onScroll={
          tabs
            ? (e) => {
                const el = e.currentTarget
                const step =
                  el.children[1].getBoundingClientRect().left -
                  el.children[0].getBoundingClientRect().left
                if (step > 0) showColumn(Math.max(0, Math.min(2, Math.round(el.scrollLeft / step))))
              }
            : undefined
        }
        className={(data.board ? 'board' : 'list') + (dragId ? ' dragging' : '')}
      >
        {(data.board ? statuses : (['doing', 'todo', 'done'] as const)).map((s) => {
          const items = tasks.filter((t) => t.status === s)
          const collapsed = closed.includes(s) && !data.board && !dragId
          if (!items.length && !data.board && !dragId) return null
          return (
            <section
              className={'group ' + (over === s && dragId ? 'over' : '')}
              key={s}
              data-status={s}
              onDragOver={(e) => {
                if (dragId) {
                  e.preventDefault()
                  setOver(s)
                }
              }}
              onDrop={(e) => drop(e, s)}
            >
              <div className="group-header">
                {data.board ? (
                  <span className={'status ' + s}>{s === 'done' && <Check size={12} />}</span>
                ) : (
                  <button
                    className="icon"
                    aria-expanded={!collapsed}
                    aria-label={'Toggle ' + statusNames[s]}
                    onClick={() => toggle(collapsed ? closed.filter((c) => c !== s) : [...closed, s])}
                  >
                    <ChevronDown size={16} style={{ transform: collapsed ? 'rotate(-90deg)' : '' }} />
                  </button>
                )}
                <h3>{statusNames[s]}</h3>
                <span className="count">{items.length}</span>
                <button
                  className="icon add-in-group"
                  aria-label={'Add to ' + statusNames[s]}
                  onClick={() => create(s)}
                >
                  <Plus size={17} />
                </button>
              </div>
              {!collapsed &&
                items.map((t) => (
                  <Item key={t.id} task={t} context={props} projects={projects} drag={drag} />
                ))}
              {data.board && !items.length && (
                <button className="add-empty" onClick={() => create(s)}>
                  <Plus size={15} />
                  Add task
                </button>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}
