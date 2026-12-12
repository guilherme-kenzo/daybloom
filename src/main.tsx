import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { invoke } from '@tauri-apps/api/core'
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
import {
  apply,
  colors,
  day,
  forDay,
  fresh,
  labelDate,
  priorities,
  type Data,
  type Project,
  type Task,
  type Status,
  type Change,
} from './model'
import { advance, note, pace, upgrades } from './farm'
import { importData, load, persist } from './storage'
import { FarmView, Journal, Pixel } from './FarmView'
import { Goal, TaskList } from './Tasks'
import { Radio } from './Radio'
import { GoalEditor, Modal, ProjectEditor, SearchTasks, Settings, TaskEditor } from './Dialogs'
import { Assistant } from './Assistant'
import { FarmGame } from './game/Game'
import { Gamepad2 } from 'lucide-react'

type Panel = 'settings' | 'search' | 'assistant' | 'journal' | 'goal' | Task | Project | null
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
  goal: 'Daily goal',
}
function App({ initial }: { initial: Data }) {
  const [data, set] = useState(() => ({ ...initial, farm: advance(initial.farm, Date.now()) }))
  const [view, setView] = useState('today')
  const [panel, open] = useState<Panel>(null)
  const [sidebar, toggle] = useState(true)
  const [expanded, expand] = useState(() => localStorage.getItem('daybloom.start') !== 'planner')
  const [radioOpen, setRadioOpen] = useState(false)
  useEffect(() => {
    if (!radioOpen) return
    const dismiss = (e: PointerEvent) => {
      if (!(e.target as Element).closest('aside,button[aria-label="Lo-fi radio"]')) setRadioOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [radioOpen])
  function play() {
    notify(null)
    toggle(true)
    patch({ farm: advance(data.farm, Date.now()) })
    expand(true)
  }
  useEffect(() => {
    localStorage.setItem('daybloom.start', expanded ? 'valley' : 'planner')
    if (!expanded) setRadioOpen(false)
  }, [expanded])
  const [hidden, hide] = useState(false)
  const [filter, setFilter] = useState(false)
  const [priority, pickPriority] = useState(-1)
  const [filterProject, pickProject] = useState('*')
  const [hideDone, pickDone] = useState(false)
  const [bonus, setBonus] = useState('')
  const [toast, notify] = useState<{ message: string; undo?: () => void } | null>(null)
  const [failure, error] = useState('')
  const scroller = useRef<HTMLElement>(null)
  const today = day(new Date(data.farm.last))
  const { tasks, projects, board, farm } = data
  const project = projects.find((p) => p.id === view)
  const todayTasks = forDay(tasks, today, today)
  const source = project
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
  const filtered = priority >= 0 || filterProject !== '*' || hideDone
  const close = () => {
    if (panel === 'assistant') void invoke('cancel_agent').catch(() => {})
    open(null)
  }
  const patch = (v: Partial<Data>) => {
    notify(null)
    set((d) => ({ ...d, ...v }))
  }
  function go(id: string) {
    setView(id)
    pickPriority(-1)
    pickProject('*')
    pickDone(false)
    setFilter(false)
    expand(false)
    scroller.current?.scrollTo(0, 0)
  }
  function change(actions: Change[], extra?: string) {
    const next = apply(data, actions)
    const xp = next.farm.xp - data.farm.xp
    const coins = next.farm.coins - data.farm.coins
    if (xp > 0) setBonus('+' + xp + ' XP' + (coins ? '   +' + coins + ' coins' : ''))
    set(next)
    const deleted = actions.some((a) => a.type === 'delete')
    if (extra || deleted || xp > 0 || actions.length > 1) {
      notify({
        message: extra || (deleted ? 'Task deleted' : xp ? 'Farm boosted' : 'Tasks updated'),
        undo: () => {
          set(data)
          setBonus('')
        },
      })
    } else notify(null)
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
    const date = view === 'upcoming' ? day(new Date(), 1) : today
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
    const diff = next.farm.xp - farm.xp
    if (diff) setBonus('+' + diff + ' XP' + (diff === 25 ? '   +15 coins' : ''))
    set(next)
    notify({
      message: 'Task moved',
      undo: () => {
        set(data)
        setBonus('')
      },
    })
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
    if (expanded) return
    // Walking is rendered by the farm itself. Wake the planner only on a new
    // activity, a clock change or a change in farm condition.
    const tick = () =>
      set((prev) => {
        const old = prev.farm
        const next = advance(old, Date.now())
        if (
          next.turn === old.turn &&
          next.last - old.last < 30000 &&
          pace(old) === pace(next) &&
          new Date(old.last).getHours() === new Date(next.last).getHours()
        )
          return prev
        return { ...prev, farm: next }
      })
    const timer = setInterval(tick, 1000)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', tick)
    }
  }, [expanded])
  useEffect(() => {
    void persist(data)
      .then(() => error(''))
      .catch((e) => error('Save failed. ' + String(e)))
  }, [
    tasks,
    projects,
    data.goals,
    board,
    data.scene,
    data.motion,
    data.station,
    data.volume,
    farm.paused,
    farm.turn,
    farm.upgrades,
    farm.world,
  ])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => notify(null), 4500)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    if (!bonus) return
    const timer = setTimeout(() => setBonus(''), 2300)
    return () => clearTimeout(timer)
  }, [bonus])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (panel || expanded) return
      if (e.key === 'Escape') {
        expand(false)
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
        (!sidebar ? 'compact ' : '') +
        (expanded ? 'focus' + (radioOpen ? ' radio-open' : '') : '')
      }
    >
      <aside>
        <div className="brand">
          <Pixel name="sprout" size={36} />
          <strong>Daybloom</strong>
          <button className="icon" onClick={() => toggle(!sidebar)} aria-label="Toggle sidebar">
            <PanelLeft size={17} />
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
          <button className="nav-item play-game" title="Play valley" onClick={play}>
            <Gamepad2 />
            <span>Play valley</span>
          </button>
          <button className="nav-item" title="Farm journal" onClick={() => open('journal')}>
            <BookOpen />
            <span>Farm journal</span>
          </button>
        </nav>
        <div className="side-bottom">
          <Radio data={data} patch={patch} />
          <button className="nav-item" title="Settings" onClick={() => open('settings')}>
            <SettingsIcon />
            <span>Settings</span>
          </button>
        </div>
      </aside>
      <main>
        {!hidden && !expanded && (
          <FarmView
            data={data}
            expanded={expanded}
            collapse={() => hide(true)}
            expand={play}
            pause={() => patch({ farm: { ...advance(farm, Date.now()), paused: !farm.paused } })}
            journal={() => open('journal')}
            bonus={bonus}
          />
        )}
        {expanded ? (
          <FarmGame
            farm={farm}
            save={(farm) => patch({ farm })}
            back={() => expand(false)}
            motion={data.motion}
            radio={() => setRadioOpen((t) => !t)}
          />
        ) : (
          <section className="workspace" ref={scroller}>
            <div className="page-head">
              <div className="title-block">
                {hidden && (
                  <button
                    className="show-farm"
                    aria-label="Show farm"
                    title="Show farm"
                    onClick={() => hide(false)}
                  >
                    <Pixel name="sprout" size={25} />
                    <ChevronDown size={14} />
                  </button>
                )}
                <h1>{project?.name || nav.find((n) => n.id === view)?.name}</h1>
                {view === 'today' && <span>{labelDate(today, true)}</span>}
                {project && (
                  <button className="icon" onClick={() => open(project)}>
                    <Ellipsis size={16} />
                  </button>
                )}
              </div>
              <div className="controls">
                <div className="switch">
                  <button className={!board ? 'on' : ''} onClick={() => patch({ board: false })}>
                    <List size={16} />
                    List
                  </button>
                  <button className={board ? 'on' : ''} onClick={() => patch({ board: true })}>
                    <Columns3 size={15} />
                    Board
                  </button>
                </div>
                <button
                  className={'filter-btn ' + (filtered ? 'active' : '')}
                  title="Filter tasks"
                  aria-label="Filter tasks"
                  onClick={() => setFilter(!filter)}
                >
                  <SlidersHorizontal size={16} />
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
                  <select
                    aria-label="Filter project"
                    value={filterProject}
                    onChange={(e) => pickProject(e.target.value)}
                  >
                    <option value="*">All projects</option>
                    <option value="">No project</option>
                    {projects.map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  aria-label="Filter priority"
                  value={priority}
                  onChange={(e) => pickPriority(+e.target.value)}
                >
                  <option value={-1}>All priorities</option>
                  {priorities.map((p, i) => (
                    <option value={i} key={i}>
                      {p} priority
                    </option>
                  ))}
                </select>
                <label>
                  <input
                    type="checkbox"
                    checked={hideDone}
                    onChange={(e) => pickDone(e.target.checked)}
                  />
                  Hide completed
                </label>
                <button
                  className="text-button"
                  onClick={() => {
                    pickPriority(-1)
                    pickProject('*')
                    pickDone(false)
                    setFilter(false)
                  }}
                >
                  Reset
                </button>
              </div>
            )}
            {view === 'today' && (
              <Goal data={data} today={today} date={today} edit={() => open('goal')} />
            )}
            <TaskList
              tasks={shown}
              data={data}
              today={today}
              view={view}
              edit={open}
              create={create}
              save={save}
              move={move}
              del={(t) => change([{ type: 'delete', id: t.id }])}
            />
          </section>
        )}
      </main>
      {panel && (
        <Modal title={panelTitle} close={close} kind={typeof panel === 'string' ? panel : ''}>
          {panel === 'journal' && <Journal farm={farm} buy={buy} />}
          {panel === 'settings' && (
            <Settings
              data={data}
              patch={patch}
              restore={(d) => {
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
              apply={(actions) => change(actions, 'Changes applied')}
            />
          )}
          {panel === 'goal' && (
            <GoalEditor
              data={data}
              date={today}
              save={(date, text) => {
                change([{ type: 'goal', date, text }], 'Goal saved for ' + labelDate(date))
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
      {failure && <div className="error save-error">{failure}</div>}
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
            <button className="primary" onClick={() => setRestored(candidate)}>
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
  .then((initial) => root.render(<App initial={initial} />))
  .catch((e) => root.render(<Recovery error={String(e)} />))
