import { advance, newFarm, reward, type Farm } from './farm'
import { defaultStation, type Station } from './stations'

export const statuses = ['todo', 'doing', 'done'] as const
export type Status = (typeof statuses)[number]
export const statusNames = { todo: 'To do', doing: 'In progress', done: 'Completed' }
export const priorities = ['None', 'Low', 'Medium', 'High'] as const
export const colors = ['#aa97ff', '#ffaf7f', '#62d4af', '#f38fb0', '#75b9ff', '#e6ca76']
export type Task = {
  id: string
  title: string
  notes: string
  status: Status
  date: string
  time: string
  project: string
  priority: number
  started?: boolean
  completed?: boolean
  finishedAt?: string
  sample?: boolean
}
export type Project = { id: string; name: string; color: string }
export type Data = {
  version: 1
  tasks: Task[]
  projects: Project[]
  goals: Record<string, string>
  farm: Farm
  scene: 'auto' | 'day' | 'sunset'
  motion: boolean
  station: number
  customStations: Station[]
  volume: number
  board: boolean
  sampleGoal?: string
}
export type Change =
  | { type: 'save'; task: Task }
  | { type: 'delete'; id: string }
  | { type: 'goal'; date: string; text: string }
export function day(date = new Date(), shift = 0) {
  const d = new Date(date)
  d.setDate(d.getDate() + shift)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function labelDate(date: string, weekday = false) {
  return new Date(date + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: weekday ? 'long' : undefined,
    month: 'short',
    day: 'numeric',
  })
}
export function shortTime(time: string) {
  const [h, m] = time.split(':')
  return (+h % 12 || 12) + ':' + m + (+h < 12 ? ' AM' : ' PM')
}
export function fresh(date: string, project = '', status: Status = 'todo'): Task {
  return { id: crypto.randomUUID(), title: '', notes: '', status, date, time: '', project, priority: 0 }
}
export function starter(now = Date.now()): Data {
  const today = day(new Date(now))
  const tomorrow = day(new Date(now), 1)
  const projects = ['Work', 'Personal', 'Learning'].map((name, i) => ({
    name,
    id: name,
    color: colors[i],
  }))
  const sample = (
    title: string,
    project: string,
    status: Status,
    priority: number,
    time: string,
    date = today,
  ): Task => ({
    ...fresh(date, project, status),
    title,
    priority,
    time,
    sample: true,
    started: status !== 'todo',
    completed: status === 'done',
    finishedAt: status === 'done' ? today : undefined,
  })
  const farm = newFarm(now)
  farm.coins = 80
  farm.crops = 4
  farm.world.bag[5] = 4
  return {
    version: 1,
    projects,
    goals: { [today]: 'Finish the landing page and share it with the team' },
    sampleGoal: today,
    farm,
    scene: 'auto',
    motion: true,
    station: defaultStation,
    customStations: [],
    volume: 0.4,
    board: false,
    tasks: [
      sample('Polish the landing page design', 'Work', 'doing', 3, '11:00'),
      sample('Send the prototype to the team', 'Work', 'todo', 2, '14:00'),
      sample('Pick up groceries', 'Personal', 'todo', 1, '17:30'),
      sample('Read a chapter of Design Systems', 'Learning', 'todo', 2, ''),
      sample('Review feedback from yesterday', 'Work', 'done', 2, '09:30'),
      sample('Water the plants', 'Personal', 'done', 1, '08:00'),
      sample('Plan next week’s sprint', 'Work', 'todo', 2, '10:00', tomorrow),
      sample('Practice sketching', 'Learning', 'todo', 1, '', day(new Date(now), 2)),
    ],
  }
}
export function apply(data: Data, actions: Change[], now = Date.now()) {
  const next = {
    ...data,
    goals: { ...data.goals },
    tasks: [...data.tasks],
    farm: advance(data.farm, now),
  }
  next.farm = { ...next.farm, log: [...next.farm.log] }
  if (next.farm.world === data.farm.world && next.farm.world)
    next.farm.world = structuredClone(next.farm.world)
  for (const a of actions) {
    if (a.type === 'delete') next.tasks = next.tasks.filter((t) => t.id !== a.id)
    if (a.type === 'goal') {
      next.goals[a.date] = a.text.trim()
      if (next.sampleGoal === a.date) delete next.sampleGoal
    }
    if (a.type !== 'save') continue
    const t = { ...a.task, title: a.task.title.trim(), sample: false }
    if (!t.title) throw new Error('Title is required.')
    const index = next.tasks.findIndex((v) => v.id === t.id)
    const old = next.tasks[index]
    const done = t.status === 'done'
    if (done) t.finishedAt = old?.finishedAt ?? day(new Date(now))
    else delete t.finishedAt
    if (t.status !== 'todo' && !old?.completed && (done || !old?.started))
      reward(next.farm, done, t.title)
    t.started = !!old?.started || t.status !== 'todo'
    t.completed = !!old?.completed || done
    if (index === -1) next.tasks.push(t)
    else next.tasks[index] = t
  }
  return next
}
export function forDay(tasks: Task[], date: string, today: string) {
  return tasks.filter((t) => {
    if (t.status === 'done') return t.finishedAt === date
    return t.date === date || (date === today && t.date !== '' && t.date < today)
  })
}
export function clearSamples(d: Data) {
  const next = { ...d, goals: { ...d.goals }, tasks: d.tasks.filter((t) => !t.sample) }
  if (d.sampleGoal) delete next.goals[d.sampleGoal]
  delete next.sampleGoal
  return next
}
