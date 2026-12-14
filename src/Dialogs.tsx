import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  clearSamples,
  colors,
  day,
  labelDate,
  statusNames,
  type Data,
  type Project,
  type Task,
} from './model'
import { android } from './bridge'
import { UpdateSettings, type useUpdates } from './Updates'
import { version } from '../package.json'
import { Reminders } from './Mobile'
import { desktop, exportData, importData } from './storage'
import { SyncSettings } from './SyncSettings'
import { PhonePip, PipSettings } from './PipProfile'
import type { SyncStatus } from './useSync'
import { Picker, statusOptions, priorityOptions, projectOptions } from './Picker'
import { ProjectBadge } from './Tasks'
import { Pixel } from './FarmView'

export function Modal({
  title,
  children,
  close,
  kind = '',
}: {
  title: string
  children: ReactNode
  close: () => void
  kind?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    if (kind === 'assistant' && android) return
    const field = el.querySelector<HTMLElement>('input:not([type=checkbox]),textarea')
    field?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={kind}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog-inner">
        {kind !== 'assistant' && (
          <header>
            <h2>{title}</h2>
            <button className="icon" onClick={close} aria-label="Close">
              <X size={19} />
            </button>
          </header>
        )}
        {children}
      </div>
    </dialog>
  )
}
// WebKit exposes a sample value for empty native time controls even when
// their placeholder is visually hidden. Only mount the editor on demand.
function ScheduleField({
  type,
  value,
  onChange,
  disabled = false,
}: {
  type: 'date' | 'time'
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const date = type === 'date'
  const label = date ? 'Due date' : 'Time'
  const Icon = date ? CalendarDays : Clock3
  useLayoutEffect(() => {
    if (!editing || !field.current || field.current === document.activeElement) return
    field.current.focus()
    // Native pickers are optional. Keyboard entry still works without one.
    try {
      field.current.showPicker?.()
    } catch {
      // Some webviews limit opening the picker programmatically.
    }
  }, [editing])
  return (
    <div className="field">
      {label}
      {value || (editing && !disabled) ? (
        <input
          ref={field}
          aria-label={label}
          type={type}
          min={date ? '0001-01-01' : undefined}
          max={date ? '9999-12-31' : undefined}
          value={value}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <button
          type="button"
          className="add-schedule"
          disabled={disabled}
          onClick={() => setEditing(true)}
        >
          <Icon size={15} aria-hidden />
          {disabled ? 'Choose a date first' : date ? 'Add date' : 'Add time'}
        </button>
      )}
    </div>
  )
}

export function TaskEditor({
  initial,
  data,
  close,
  save,
  del,
}: {
  initial: Task
  data: Data
  close: () => void
  save: (t: Task) => void
  del: () => void
}) {
  const [t, set] = useState(initial)
  const today = day(new Date(data.farm.last))
  const tomorrow = day(new Date(data.farm.last), 1)
  const existing = data.tasks.some((o) => o.id === initial.id)
  const patch = (v: Partial<Task>) => set({ ...t, ...v })
  const [confirm, setConfirm] = useState(false)
  return (
    <form
      className="task-editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (t.title.trim()) save(t)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.requestSubmit()
      }}
    >
      <div className="task-copy">
        <input
          className="title-input"
          aria-label="Task title"
          value={t.title}
          placeholder="Task title"
          maxLength={300}
          required
          onChange={(e) => patch({ title: e.target.value })}
        />
        <textarea
          aria-label="Notes"
          rows={3}
          placeholder="Add notes…"
          value={t.notes}
          maxLength={20000}
          onChange={(e) => patch({ notes: e.target.value })}
        />
      </div>
      <div className="fields">
        <div className="field">
          Status
          <Picker
            label="Status"
            value={t.status}
            options={statusOptions}
            onChange={(status) => patch({ status })}
          />
        </div>
        <div className="field">
          Priority
          <Picker
            label="Priority"
            value={t.priority}
            options={priorityOptions()}
            onChange={(priority) => patch({ priority })}
          />
        </div>
        <div className="field project-field">
          Project
          <Picker
            label="Project"
            value={t.project}
            options={projectOptions(data.projects)}
            onChange={(project) => patch({ project })}
          />
        </div>
        <ScheduleField
          type="date"
          value={t.date}
          onChange={(date) => patch({ date, time: date ? t.time : '' })}
        />
        <ScheduleField
          type="time"
          disabled={!t.date}
          value={t.time}
          onChange={(time) => patch({ time })}
        />
      </div>
      <div className="short-dates" role="group" aria-label="Schedule">
        {(
          [
            [today, 'Today'],
            [tomorrow, 'Tomorrow'],
            ['', 'No date'],
          ] as const
        ).map(([date, label]) => (
          <button
            type="button"
            key={label}
            aria-pressed={t.date === date}
            onClick={() => patch({ date, time: date ? t.time : '' })}
          >
            {label}
          </button>
        ))}
        {t.time && (
          <button type="button" className="clear-time" onClick={() => patch({ time: '' })}>
            <X size={13} />
            Clear time
          </button>
        )}
      </div>
      <div className="actions">
        {existing && (
          <button
            type="button"
            className="text-button danger"
            onClick={() => (confirm ? del() : setConfirm(true))}
          >
            <Trash2 size={15} />
            {confirm ? 'Confirm delete' : 'Delete'}
          </button>
        )}
        <button className="subtle" type="button" onClick={close}>
          Cancel
        </button>
        <button className="primary" disabled={!t.title.trim()}>
          {existing ? 'Save changes' : 'Create task'}
        </button>
      </div>
    </form>
  )
}
export function GoalEditor({
  data,
  date,
  save,
}: {
  data: Data
  date: string
  save: (goals: [string, string][]) => void
}) {
  const [current, setCurrent] = useState(date)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const text = drafts[current] ?? data.goals[current] ?? ''
  const changes = Object.entries(drafts).filter(
    ([date, value]) => value.trim() !== (data.goals[date] ?? ''),
  )
  function go(d: string) {
    if (d) setCurrent(d)
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        save(changes.length ? changes : [[current, text]])
      }}
    >
      <textarea
        maxLength={300}
        aria-label="Daily goal"
        placeholder="What would make this a good day?"
        value={text}
        rows={4}
        onChange={(e) => setDrafts({ ...drafts, [current]: e.target.value })}
      />
      {changes.some(([date]) => date !== current) && (
        <div className="goal-drafts">
          Unsaved goals
          {changes.map(([date]) => (
            <button key={date} type="button" aria-pressed={current === date} onClick={() => go(date)}>
              {labelDate(date)}
            </button>
          ))}
        </div>
      )}
      <div className="goal-date">
        <button
          type="button"
          aria-label="Previous day"
          className="icon"
          onClick={() => go(day(new Date(current + 'T12:00:00'), -1))}
        >
          <ChevronLeft size={16} />
        </button>
        <input aria-label="Goal date" type="date" value={current} onChange={(e) => go(e.target.value)} />
        <button
          type="button"
          aria-label="Next day"
          className="icon"
          onClick={() => go(day(new Date(current + 'T12:00:00'), 1))}
        >
          <ChevronRight size={16} />
        </button>
        <button className="primary">
          {changes.length > 1 ? 'Save ' + changes.length + ' goals' : 'Save goal'}
        </button>
      </div>
    </form>
  )
}
export function ProjectEditor({
  initial,
  data,
  save,
  del,
}: {
  initial: Project
  data: Data
  save: (p: Project) => void
  del: () => void
}) {
  const [p, set] = useState(initial)
  const [confirm, setConfirm] = useState(false)
  const exists = data.projects.some((o) => o.id === p.id)
  const duplicate = data.projects.some(
    (o) => o.id !== p.id && o.name.toLowerCase() === p.name.trim().toLowerCase(),
  )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!duplicate && p.name.trim()) save({ ...p, name: p.name.trim() })
      }}
    >
      <input
        aria-label="Project name"
        placeholder="Project name"
        value={p.name}
        maxLength={36}
        required
        onChange={(e) => set({ ...p, name: e.target.value })}
      />
      {duplicate && <p className="error">This name is already in use.</p>}
      <div className="swatches">
        {colors.map((c) => (
          <button
            type="button"
            aria-label={'Choose ' + c}
            key={c}
            style={{ background: c }}
            onClick={() => set({ ...p, color: c })}
          >
            {p.color === c && <Check size={16} />}
          </button>
        ))}
      </div>
      {confirm && <p className="hint">Tasks in this project will move to No project.</p>}
      <div className="actions">
        {exists && (
          <button
            type="button"
            className="text-button danger"
            onClick={() => (confirm ? del() : setConfirm(true))}
          >
            {confirm ? 'Confirm delete' : 'Delete project'}
          </button>
        )}
        <button className="primary" disabled={duplicate || !p.name.trim()}>
          {exists ? 'Save project' : 'Create project'}
        </button>
      </div>
    </form>
  )
}
export function SearchTasks({ data, edit }: { data: Data; edit: (t: Task) => void }) {
  const [query, set] = useState('')
  const [highlight, setHighlight] = useState(0)
  const results = useRef<HTMLDivElement>(null)
  useEffect(() => {
    results.current?.children[highlight]?.scrollIntoView({ block: 'nearest' })
  }, [query, highlight])
  const matches = data.tasks.filter((t) =>
    (t.title + ' ' + t.notes).toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <>
      <div className="search-input">
        <Search size={18} />
        <input
          placeholder="Search titles and notes…"
          role="combobox"
          aria-label="Search tasks"
          aria-expanded={true}
          aria-controls="task-results"
          aria-activedescendant={matches.length ? 'match-' + highlight : undefined}
          value={query}
          onChange={(e) => {
            set(e.target.value)
            setHighlight(0)
          }}
          onKeyDown={(e) => {
            if (!matches.length || e.nativeEvent.isComposing) return
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setHighlight(
                (highlight + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length,
              )
            }
            if (e.key === 'Enter') {
              e.preventDefault()
              edit(matches[highlight])
            }
          }}
        />
      </div>
      <div className="results" ref={results} role="listbox" id="task-results" aria-label="Tasks">
        {matches.map((t, i) => (
          <button
            key={t.id}
            id={'match-' + i}
            role="option"
            aria-selected={highlight === i}
            tabIndex={-1}
            onPointerMove={() => setHighlight(i)}
            onClick={() => edit(t)}
          >
            <span className="match-title">
              <span className={'status ' + t.status} aria-label={statusNames[t.status]}>
                {t.status === 'done' && <Check size={12} />}
              </span>
              {t.title}
            </span>
            <ProjectBadge project={data.projects.find((p) => p.id === t.project)} />
            {t.date && <small>{labelDate(t.date)}</small>}
          </button>
        ))}
      </div>
      {!matches.length ? (
        <p className="hint">No matching tasks.</p>
      ) : (
        <div className="search-hint">
          <span>
            {matches.length} {matches.length === 1 ? 'task' : 'tasks'}
          </span>
          <kbd>↑</kbd>
          <kbd>↓</kbd> Navigate<kbd>↵</kbd> Open
        </div>
      )}
    </>
  )
}
export function Settings({
  data,
  patch,
  restore,
  sync,
  updates,
}: {
  updates: ReturnType<typeof useUpdates>
  sync: SyncStatus
  data: Data
  patch: (d: Partial<Data>) => void
  restore: (d: Data) => void
}) {
  const [pending, setPending] = useState<Data | null>(null)
  const [message, show] = useState('')
  const [clear, setClear] = useState(false)
  async function backup() {
    try {
      if (await exportData(data)) show('Backup saved.')
    } catch (e) {
      show(String(e))
    }
  }
  async function read() {
    try {
      show('')
      setPending(await importData())
    } catch {
      show('Could not open that file. Choose a Daybloom JSON backup.')
    }
  }
  return (
    <div className="settings">
      {desktop && <UpdateSettings state={updates} blocked={!!sync.failure || sync.busy} />}
      <h3>Farm lighting</h3>
      <div className="scenes">
        {(['auto', 'day', 'sunset'] as const).map((s, i) => (
          <button
            key={s}
            onClick={() => patch({ scene: s })}
            className={data.scene === s ? 'selected' : ''}
          >
            <div className={s} />
            {['Valley time', 'Daylight', 'Sunset'][i]}
          </button>
        ))}
      </div>
      <label className="setting-row">
        Animate the farm
        <input
          type="checkbox"
          checked={data.motion}
          onChange={(e) => patch({ motion: e.target.checked })}
        />
      </label>
      {android && <Reminders />}
      {desktop && <SyncSettings sync={sync} />}
      {android ? <PhonePip /> : desktop && <PipSettings />}
      <h3>Workspace</h3>
      <div className="row">
        <button className="subtle" onClick={backup}>
          <Download size={15} />
          Export backup
        </button>
        <button className="subtle" onClick={read}>
          <Upload size={15} />
          Import backup
        </button>
      </div>
      {message && <p className="hint">{message}</p>}
      {pending && (
        <>
          {sync.connection && (
            <p className="hint">
              Disconnect sync before restoring a local backup. This protects the other machines from an
              accidental replacement.
            </p>
          )}
          <p>Replace this workspace with {pending.tasks.length} tasks and the farm in your backup?</p>
          <div className="row">
            <button className="subtle" onClick={() => setPending(null)}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={!!sync.connection || sync.busy}
              onClick={() => restore(pending)}
            >
              Restore backup
            </button>
          </div>
        </>
      )}
      {(data.sampleGoal || data.tasks.some((t) => t.sample)) && (
        <div className="setting-row">
          <span>
            Starter tasks and goal<small>Keep everything you’ve edited.</small>
          </span>
          <button
            className="subtle danger"
            onClick={() => {
              if (clear) patch(clearSamples(data))
              else setClear(true)
            }}
          >
            {clear ? 'Confirm removal' : 'Remove examples'}
          </button>
        </div>
      )}
      <h3 className="shortcut">Keyboard shortcuts</h3>
      {['New task', 'Search', 'Ask Pip', 'Switch list / board', 'Toggle sidebar'].map((s, i) => (
        <div className="shortcut" key={s}>
          {s}
          <kbd>⌘ {['N', 'K', 'J', 'B', '\\'][i]}</kbd>
        </div>
      ))}
      <div className="credits">
        <Pixel name="sprout" size={20} /> Daybloom · {version}
      </div>
    </div>
  )
}
