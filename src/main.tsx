import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Dock, Calendar, useTouchLayout } from './Mobile'
import { android, invoke } from './bridge'
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  Columns3,
  Ellipsis,
  Folder,
  List,
  ListChecks,
  PanelLeft,
  Plus,
  Search,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/nunito/index.css'
import './style.css'
import './farm.css'
import './planner.css'
import './mobile.css'
import { Picker, projectOptions, priorityOptions, priorityName } from './Picker'
import {
  apply,
  colors,
  day,
  forDay,
  fresh,
  labelDate,
  type Data,
  type Project,
  type Task,
  type Status,
  type Change,
} from './model'
import { advance, note, upgrades } from './farm'
import { desktop, importData, load } from './storage'
import { useUpdates } from './Updates'
import { useSync } from './useSync'
import { FarmView, Journal, Pixel } from './FarmView'
import { useReturnJournal, ReturnNotice } from './ReturnJournal'
import { Ahead } from './TouchTasks'
import { Goal, TaskList } from './Tasks'
import { Radio } from './Radio'
import { GoalEditor, Modal, ProjectEditor, SearchTasks, Settings, TaskEditor } from './Dialogs'
import { Assistant } from './Assistant'
import { Routine } from './game/autoplay'
import { useVillage } from './useVillage'

type Panel =
  'settings' | 'search' | 'assistant' | 'journal' | 'map' | 'returns' | 'goal' | Task | Project | null
const nav = [
  { id: 'today', name: 'Today', icon: Sun },
  { id: 'upcoming', name: 'Upcoming', icon: CalendarDays },
  { id: 'all', name: 'All tasks', icon: ListChecks },
]
const hints: Record<string, string> = {
  settings: 'Settings',
  search: 'Search tasks',
  assistant: 'Ask Pip',
  journal: 'Farm journal',
  map: 'Farm journal',
  returns: 'Farm journal',
  goal: 'Daily goal',
}
function App({ initial, checkpoint }: { initial: Data; checkpoint?: unknown }) {
  const [data, set] = useState(() => ({ ...initial, farm: advance(initial.farm, Date.now()) }))
  const [view, setView] = useState('today')
  const [panel, open] = useState<Panel>(null)
  const mobile = useTouchLayout()
  const updates = useUpdates()
  const [shares, queueShares] = useState<string[]>([])
  const [drawer, showDrawer] = useState(false)
  const [selected, choose] = useState('')
  const [immersive, expand] = useState(false)
  const [sidebar, toggle] = useState(true)
  const [hidden, hide] = useState(() => mobile && localStorage.getItem('daybloom.hide-farm') === 'yes')
  function hideFarm(value: boolean) {
    hide(value)
    if (mobile) localStorage.setItem('daybloom.hide-farm', value ? 'yes' : 'no')
  }
  const [filter, setFilter] = useState(false)
  const [priority, pickPriority] = useState(-1)
  const [filterProject, pickProject] = useState('*')
  const [hideDone, pickDone] = useState(false)
  const [bloom, celebrate] = useState(0)
  const [assistantEditing, setAssistantEditing] = useState(false)
  const [toast, notify] = useState<{ message: string; undo?: () => void } | null>(null)
  const editing =
    (typeof panel === 'object' && panel !== null) ||
    panel === 'goal' ||
    (panel === 'assistant' && assistantEditing) ||
    !!toast?.undo
  const sync = useSync(data, checkpoint, editing, (next) => {
    set(next)
    if (!nav.some((n) => n.id === view) && !next.projects.some((p) => p.id === view)) go('all')
    if (filterProject && filterProject !== '*' && !next.projects.some((p) => p.id === filterProject))
      pickProject('*')
  })
  const scroller = useRef<HTMLElement>(null)
  const village = useVillage(data, set, sync)
  const today = day(new Date(data.farm.last))
  const { tasks, projects, board, farm } = data
  const visits = useReturnJournal(farm)
  const project = projects.find((p) => p.id === view)
  const todayTasks = forDay(tasks, today, today)
  const agenda = mobile && view === 'upcoming' ? selected : ''
  const source = agenda
    ? forDay(tasks, agenda, today)
    : project
      ? tasks.filter((t) => t.project === view)
      : view === 'today'
        ? todayTasks
        : view === 'upcoming'
          ? tasks
              .filter((t) => t.date > today && t.status !== 'done')
              .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
          : tasks
  const shown = source.filter(
    (t) =>
      (priority < 0 || t.priority === priority) &&
      (filterProject === '*' || t.project === filterProject) &&
      (!hideDone || t.status !== 'done'),
  )
  const activeFilters = [
    ...(filterProject === '*'
      ? []
      : [
          {
            key: 'project',
            label: projects.find((p) => p.id === filterProject)?.name ?? 'No project',
            remove: () => pickProject('*'),
          },
        ]),
    ...(priority < 0
      ? []
      : [{ key: 'priority', label: priorityName(priority), remove: () => pickPriority(-1) }]),
    ...(hideDone ? [{ key: 'done', label: 'Hide completed', remove: () => pickDone(false) }] : []),
  ]
  const filtered = activeFilters.length > 0
  function resetFilters() {
    pickPriority(-1)
    pickProject('*')
    pickDone(false)
    setFilter(false)
  }
  const close = () => {
    if (panel === 'assistant') void invoke('cancel_agent').catch(() => {})
    open(null)
  }
  const patch = (v: Partial<Data>) => {
    notify(null)
    set((d) => ({ ...d, ...v }))
  }
  function go(id: string) {
    showDrawer(false)
    choose('')
    setView(id)
    resetFilters()
    scroller.current?.scrollTo(0, 0)
    scroller.current?.parentElement?.scrollTo(0, 0)
  }
  function commitTasks(next: Data, message: string) {
    // Both drag-and-drop and agent changes use the same cue. A
    // routine XP gain while the task is open is unrelated to the task.
    const count = (next.farm.world.stats.tasks || 0) - (farm.world.stats.tasks || 0)
    if (count > 0) {
      celebrate(next.farm.world.stats.tasks)
      message = count === 1 ? 'Task complete' : count + ' tasks complete'
      if (hidden)
        message += farm.paused ? ' · Garden ready on resume' : ' · A little help for the garden'
    }
    set(next)
    notify({
      message,
      undo: () => {
        set({ ...data, farm: advance(data.farm, Date.now()) })
        celebrate(0)
      },
    })
  }
  function change(actions: Change[], extra?: string) {
    const deleted = actions.some((a) => a.type === 'delete')
    commitTasks(
      apply(data, actions),
      extra || (deleted ? 'Task deleted' : actions.length > 1 ? 'Tasks updated' : 'Task updated'),
    )
  }
  function save(task: Task) {
    let message = ''
    if (view === 'today' && task.status !== 'done' && (!task.date || task.date > today))
      message = task.date ? 'Scheduled for ' + labelDate(task.date) : 'Saved in All tasks'
    else if (!tasks.some((t) => t.id === task.id) && task.status === 'todo') message = 'Task created'
    change([{ type: 'save', task }], message)
    close()
  }
  function create(status: Status = 'todo') {
    const date = agenda || (view === 'upcoming' ? day(new Date(), 1) : today)
    open({
      ...fresh(date, project?.id || (filterProject === '*' ? '' : filterProject), status),
      priority: Math.max(0, priority),
    })
  }
  function move(id: string, status: Status, before?: string) {
    const t = tasks.find((t) => t.id === id)
    if (!t || id === before) return
    const next =
      t.status === status ? { ...data } : apply(data, [{ type: 'save', task: { ...t, status } }])
    const item = next.tasks.find((t) => t.id === id)!
    next.tasks = next.tasks.filter((t) => t.id !== id)
    const index = next.tasks.findIndex((t) => t.id === before)
    next.tasks.splice(index < 0 ? next.tasks.length : index, 0, item)
    commitTasks(next, 'Task moved')
  }
  function buy(id: string) {
    const item = upgrades.find((u) => u.id === id)!
    if (farm.coins < item.price || farm.upgrades.includes(id)) return
    const next = {
      ...farm,
      coins: farm.coins - item.price,
      upgrades: [...farm.upgrades, id],
      log: [...farm.log],
    }
    note(next, 'Welcomed ' + item.name.toLowerCase() + ' to the farm.')
    patch({ farm: next })
  }
  useEffect(() => {
    // Schedule the next actual outcome, even when the header is hidden.
    const due = farm.paused ? Infinity : new Routine(farm).plan().duration - farm.elapsed
    const expires = farm.gardenUntil && !farm.paused ? farm.gardenUntil - farm.last : Infinity
    const tick = () => {
      if (!document.hidden) set((prev) => ({ ...prev, farm: advance(prev.farm, Date.now()) }))
    }
    const timeout = setTimeout(
      tick,
      Math.max(16, Math.min(30000, due + 1, expires) - (Date.now() - farm.last)),
    )
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timeout)
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [farm])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => notify(null), 4500)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    if (!bloom) return
    const timer = setTimeout(() => celebrate(0), 3300)
    return () => clearTimeout(timer)
  }, [bloom])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (panel) return
      if (e.defaultPrevented) return
      if (e.key === 'Escape') {
        setFilter(false)
        return
      }
      if (!e.metaKey && !e.ctrlKey) return
      const cmd = e.key.toLowerCase()
      if (!['k', 'j', 'n', 'b', '\\'].includes(cmd)) return
      e.preventDefault()
      if (cmd === 'n') create()
      if (cmd === 'k') open('search')
      if (cmd === 'j') open('assistant')
      if (cmd === 'b') patch({ board: !board })
      if (cmd === '\\') toggle(!sidebar)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    if (!mobile) return
    const back = () => {
      if (document.querySelector('.picker-menu,.quick,.station-list')) {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        )
        return
      }
      const dialog = document.querySelector('dialog[open]')
      if (dialog?.querySelector('.chat-options')) {
        ;(dialog.querySelector('.tool-mode[aria-expanded]') as HTMLElement)?.click()
        return
      }
      if (dialog?.querySelector('.chat-library')) {
        ;(dialog.querySelector('.chat-header .text-button') as HTMLElement)?.click()
        return
      }
      if (dialog) {
        dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
        return
      }
      if (drawer) showDrawer(false)
      else if (immersive) expand(false)
      else if (filter) setFilter(false)
      else if (agenda) choose('')
      else if (view !== 'today') go('today')
      else if (android) void invoke('background')
    }
    const launch = (e: Event) => {
      const action = (e as CustomEvent<string>).detail
      if (panel || document.querySelector('dialog[open]')) return
      showDrawer(false)
      expand(false)
      if (action === 'pip') open('assistant')
      if (action === 'journal') open('journal')
      if (action === 'today') go('today')
      if (action === 'radio') showDrawer(true)
      if (action === 'add') open(fresh(today))
      if (action.startsWith('task:')) open(tasks.find((t) => t.id === action.slice(5)) || 'search')
    }
    const share = (e: Event) => {
      const raw = (e as CustomEvent<string>).detail
      if (typeof raw === 'string' && raw.trim())
        queueShares((list) => [...list, raw.trim().slice(0, 20000)])
    }
    window.addEventListener('daybloom:share', share)
    window.addEventListener('daybloom:back', back)
    window.addEventListener('daybloom:shortcut', launch)
    return () => {
      window.removeEventListener('daybloom:share', share)
      window.removeEventListener('daybloom:back', back)
      window.removeEventListener('daybloom:shortcut', launch)
    }
  })
  useEffect(() => {
    if (!shares.length || panel || document.querySelector('dialog[open]')) return
    const text = shares[0]
    const first = text.split(/\r?\n/)[0]
    const title = first.slice(0, 300)
    const notes = first.length > 300 ? text : text.slice(first.length).trim()
    showDrawer(false)
    expand(false)
    open({ ...fresh(today), title, notes })
    queueShares(shares.slice(1))
  }, [panel, shares, today])
  useEffect(() => {
    if (android) void invoke('ready')
  }, [])
  const panelTitle = !panel
    ? ''
    : typeof panel === 'string'
      ? hints[panel]
      : 'title' in panel
        ? tasks.some((t) => t.id === panel.id)
          ? 'Edit task'
          : 'New task'
        : projects.some((p) => p.id === panel.id)
          ? 'Edit project'
          : 'New project'
  return (
    <div
      className={
        'app ' +
        (!mobile && !sidebar ? 'compact' : '') +
        (mobile && drawer ? ' drawer-open' : '') +
        (mobile && immersive ? ' immersive' : '')
      }
    >
      {mobile && drawer && (
        <button className="scrim" aria-label="Close menu" onClick={() => showDrawer(false)} />
      )}
      <aside inert={mobile && !drawer}>
        <div className="brand">
          <Pixel name="sprout" size={36} />
          <strong>Daybloom</strong>
          <button
            className="icon"
            onClick={() => (mobile ? showDrawer(false) : toggle(!sidebar))}
            aria-label={mobile ? 'Close' : 'Toggle sidebar'}
          >
            {mobile ? <X /> : <PanelLeft size={17} />}
          </button>
        </div>
        <nav>
          <button className="nav-item" title="Search" onClick={() => open('search')}>
            <Search />
            <span>Search</span>
            <kbd>⌘ K</kbd>
          </button>
          {nav.map((n) => (
            <button
              key={n.id}
              title={n.name}
              aria-current={view === n.id ? 'page' : undefined}
              className={'nav-item ' + (view === n.id ? 'active' : '')}
              onClick={() => go(n.id)}
            >
              <n.icon />
              <span>{n.name}</span>
              {n.id === 'today' && <small>{todayTasks.filter((t) => t.status !== 'done').length}</small>}
            </button>
          ))}
          <button title="Ask Pip" className="nav-item ask" onClick={() => open('assistant')}>
            <Sparkles />
            <span>Ask Pip</span>
            <kbd>⌘ J</kbd>
          </button>
          <div className="nav-heading">
            Projects
            <button
              className="icon"
              title="New project"
              aria-label="New project"
              onClick={() =>
                open({
                  id: crypto.randomUUID(),
                  name: '',
                  color: colors[projects.length % colors.length],
                })
              }
            >
              <Plus size={16} />
            </button>
          </div>
          {projects.map((p) => (
            <div className="project-link" key={p.id}>
              <button
                className={'nav-item ' + (p.id === view ? 'active' : '')}
                aria-current={p.id === view ? 'page' : undefined}
                title={p.name}
                onClick={() => go(p.id)}
              >
                <Folder style={{ color: p.color, fill: p.color + '25' }} />
                <span>{p.name}</span>
              </button>
              <button className="icon" onClick={() => open(p)} aria-label={'Edit ' + p.name}>
                <Ellipsis size={15} />
              </button>
            </div>
          ))}
          <div className="separator" />
          <button className="nav-item" title="Farm journal" onClick={() => open('journal')}>
            <BookOpen />
            <span>Farm journal</span>
          </button>
        </nav>
        <div className="side-bottom">
          <Radio data={data} patch={patch} />
          <button
            className="nav-item"
            aria-label="Settings"
            aria-description={sync.error || undefined}
            title="Settings"
            onClick={() => open('settings')}
          >
            <SettingsIcon />
            <span>Settings</span>
            {updates.next && <small className="update-badge">Update</small>}
            {sync.connection && (
              <i
                className={'sync-dot' + (sync.error ? ' offline' : '')}
                title={sync.error || 'Sync connected'}
              />
            )}
          </button>
        </div>
      </aside>
      {mobile && (
        <Dock
          view={view}
          go={go}
          add={() => create()}
          pip={() => open('assistant')}
          more={() => showDrawer(true)}
          offline={!!sync.error}
          update={!!updates.next}
        />
      )}
      <main inert={mobile && drawer}>
        {!hidden && (
          <FarmView
            data={data}
            collapse={() => {
              expand(false)
              hideFarm(true)
            }}
            full={mobile ? immersive : undefined}
            idle={visits.idle}
            covered={mobile && (drawer || !!panel)}
            expand={() => expand(!immersive)}
            radio={() => showDrawer(true)}
            pause={() => patch({ farm: { ...advance(farm, Date.now()), paused: !farm.paused } })}
            journal={() => open('journal')}
            atlas={() => open('map')}
            bloom={bloom}
          />
        )}
        {hidden && (
          <button
            type="button"
            className="show-farm"
            aria-label="Show farm"
            title="Show farm"
            onClick={() => hideFarm(false)}
          >
            <Pixel name="sprout" size={22} /> Show farm <ChevronDown size={15} />
          </button>
        )}
        <section className="workspace" ref={scroller}>
          <div className="page-head">
            <div className="title-block">
              <h1>{project?.name || nav.find((n) => n.id === view)?.name}</h1>
              {view === 'today' && <span>{labelDate(today, true)}</span>}
              {project && (
                <button className="icon" aria-label="Project settings" onClick={() => open(project)}>
                  <Ellipsis size={16} />
                </button>
              )}
            </div>
            <div className="controls">
              {mobile && (
                <button
                  className="icon search-now"
                  aria-label="Search tasks"
                  onClick={() => open('search')}
                >
                  <Search size={19} />
                </button>
              )}
              <div className="switch" role="group" aria-label="Task layout">
                <button
                  aria-pressed={!board}
                  className={!board ? 'on' : ''}
                  onClick={() => patch({ board: false })}
                >
                  <List size={16} />
                  List
                </button>
                <button
                  aria-pressed={board}
                  className={board ? 'on' : ''}
                  onClick={() => patch({ board: true })}
                >
                  <Columns3 size={15} />
                  Board
                </button>
              </div>
              <button
                className={'filter-btn ' + (filtered || filter ? 'active' : '')}
                aria-expanded={filter}
                title="Filter tasks"
                aria-label="Filter tasks"
                onClick={() => setFilter(!filter)}
              >
                <SlidersHorizontal size={16} />
                <span>Filter</span>
                {filtered && <b>{activeFilters.length}</b>}
              </button>
              <button className="primary" onClick={() => create()}>
                <Plus size={17} strokeWidth={2.3} />
                New task
              </button>
            </div>
          </div>
          {filter && (
            <div className="filters">
              {!project && (
                <Picker
                  label="Filter project"
                  options={projectOptions(projects, true)}
                  value={filterProject}
                  onChange={pickProject}
                />
              )}
              <Picker
                label="Filter priority"
                options={priorityOptions(true)}
                value={priority}
                onChange={pickPriority}
              />
              <label>
                <input type="checkbox" checked={hideDone} onChange={(e) => pickDone(e.target.checked)} />
                Hide completed
              </label>
              <button className="text-button" onClick={resetFilters}>
                Reset
              </button>
            </div>
          )}
          {filtered && !filter && (
            <div className="filter-summary" aria-label="Active filters">
              {activeFilters.map((f) => (
                <button key={f.key} aria-label={'Remove ' + f.label + ' filter'} onClick={f.remove}>
                  <span>{f.label}</span>
                  <X size={13} />
                </button>
              ))}
              <span>
                {shown.length} of {source.length} tasks
              </span>
            </div>
          )}
          {visits.unread && (
            <ReturnNotice
              open={() => {
                visits.dismiss()
                open('returns')
              }}
              dismiss={visits.dismiss}
            />
          )}
          {mobile && view === 'upcoming' && (
            <Calendar today={today} data={data} selected={agenda} choose={choose} />
          )}
          {(view === 'today' || agenda) && (
            <Goal
              filtered={filtered}
              data={data}
              today={today}
              date={agenda || today}
              edit={() => open('goal')}
            />
          )}
          <TaskList
            key={view + agenda}
            tasks={shown}
            filtered={filtered}
            resetFilters={resetFilters}
            update={(task) => change([{ type: 'save', task }], 'Task updated')}
            data={data}
            today={today}
            view={view}
            edit={open}
            create={create}
            save={save}
            move={move}
            del={(t) => change([{ type: 'delete', id: t.id }])}
          />
          {mobile &&
            view === 'today' &&
            !board &&
            !filtered &&
            todayTasks.filter((t) => t.status !== 'done').length <= 3 && (
              <Ahead
                data={data}
                today={today}
                choose={(date) => {
                  go('upcoming')
                  choose(date)
                }}
              />
            )}
        </section>
      </main>
      {panel && (
        <Modal
          key={typeof panel === 'string' ? panel : panel.id}
          title={panelTitle}
          close={close}
          kind={
            panel === 'map' || panel === 'returns' ? 'journal' : typeof panel === 'string' ? panel : ''
          }
        >
          {(panel === 'journal' || panel === 'map' || panel === 'returns') && (
            <Journal
              village={village}
              visits={visits}
              diary={panel === 'returns'}
              farm={farm}
              buy={buy}
              showMap={panel === 'map'}
            />
          )}
          {panel === 'settings' && (
            <Settings
              data={data}
              patch={patch}
              sync={sync}
              updates={updates}
              restore={(d) => {
                sync.reset()
                celebrate(0)
                set({ ...d, farm: advance(d.farm, Date.now()) })
                go('today')
                close()
                notify({ message: 'Backup restored' })
              }}
            />
          )}
          {panel === 'search' && <SearchTasks data={data} edit={open} />}
          {panel === 'assistant' && (
            <Assistant
              data={data}
              close={close}
              setEditing={setAssistantEditing}
              apply={(actions, message) => change(actions, message || 'Changes applied')}
            />
          )}
          {panel === 'goal' && (
            <GoalEditor
              data={data}
              date={agenda || today}
              save={(goals) => {
                change(
                  goals.map(([date, text]) => ({ type: 'goal', date, text })),
                  goals.length > 1
                    ? goals.length + ' goals saved'
                    : 'Goal saved for ' + labelDate(goals[0][0]),
                )
                close()
              }}
            />
          )}
          {typeof panel === 'object' &&
            ('title' in panel ? (
              <TaskEditor
                initial={panel}
                data={data}
                close={close}
                save={save}
                del={() => {
                  change([{ type: 'delete', id: panel.id }])
                  close()
                }}
              />
            ) : (
              <ProjectEditor
                initial={panel}
                data={data}
                save={(p) => {
                  const existing = projects.some((o) => o.id === p.id)
                  patch({
                    projects: existing ? projects.map((o) => (o.id === p.id ? p : o)) : [...projects, p],
                  })
                  close()
                  if (!existing) go(p.id)
                }}
                del={() => {
                  patch({
                    tasks: tasks.map((t) => (t.project === panel.id ? { ...t, project: '' } : t)),
                    projects: projects.filter((p) => p.id !== panel.id),
                  })
                  go('all')
                  close()
                }}
              />
            ))}
        </Modal>
      )}
      {toast && !panel && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast.message}
          {toast.undo && (
            <button
              onClick={() => {
                toast.undo?.()
                notify(null)
              }}
            >
              Undo
            </button>
          )}
          <button className="icon" onClick={() => notify(null)}>
            <X size={15} />
          </button>
        </div>
      )}
      {sync.failure && <div className="error save-error">{sync.failure}</div>}
    </div>
  )
}
function Recovery({ error }: { error: string }) {
  const [info, setInfo] = useState(error)
  const [candidate, choose] = useState<Data | null>(null)
  const [restored, setRestored] = useState<Data | null>(null)
  if (restored) return <App initial={restored} />
  async function browse() {
    try {
      choose(await importData())
    } catch {
      setInfo('Could not open the backup. Choose a valid Daybloom JSON file.')
    }
  }
  return (
    <div className="empty recovery">
      <Pixel name="sprout" size={45} />
      <h2>Unable to load your workspace</h2>
      <p>{info}</p>
      <p>Your saved data has been left untouched.</p>
      {candidate ? (
        <>
          <p>Replace it with the backup containing {candidate.tasks.length} tasks?</p>
          <div className="row">
            <button className="subtle" onClick={() => choose(null)}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={async () => {
                try {
                  if (desktop) await invoke('sync_disconnect')
                  setRestored(candidate)
                } catch (e) {
                  setInfo(String(e))
                }
              }}
            >
              Restore backup
            </button>
          </div>
        </>
      ) : (
        <div className="row">
          <button className="subtle" onClick={browse}>
            Open backup
          </button>
          <button className="primary" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
load()
  .then(({ data, checkpoint }) => root.render(<App initial={data} checkpoint={checkpoint} />))
  .catch((e) => root.render(<Recovery error={String(e)} />))
