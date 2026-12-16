import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { invoke } from './bridge'
import type { Data } from './model'
import { desktop, persist } from './storage'
import { synchronize, type Checkpoint } from './sync'

type Connection = { url: string; server: string }
type Status = {
  connection: Connection | null
  busy: boolean
  error: string
  last?: number
  conflictAt?: number
  waiting?: boolean
}

export function useSync(data: Data, initial: unknown, blocked: boolean, install: (data: Data) => void) {
  const checkpoint = useRef(initial)
  const latest = useRef({ data, blocked, install })
  useLayoutEffect(() => {
    latest.current = { data, blocked, install }
  })
  const [state, update] = useState<Status>({
    connection: null,
    error: '',
    busy: desktop,
    conflictAt: (initial as Checkpoint | undefined)?.conflictAt,
  })
  const [failure, error] = useState('')
  const connection = useRef<Connection | null>(null)
  const running = useRef(false)
  const failures = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const { tasks, projects, goals, farm } = data
  const deferred = useRef(false)
  function schedule(delay: number) {
    clearTimeout(timer.current)
    if (connection.current) timer.current = setTimeout(() => void run(), delay)
  }
  useEffect(() => {
    void persist(data, checkpoint.current)
      .then(() => error(''))
      .catch((e) => error('Save failed. ' + String(e)))
  }, [
    tasks,
    projects,
    goals,
    data.board,
    data.scene,
    data.motion,
    data.station,
    data.customStations,
    data.volume,
    farm.paused,
    farm.village,
    farm.turn,
    farm.upgrades,
    farm.world,
  ])
  useEffect(() => {
    if (!desktop) return
    void invoke<Connection | null>('sync_settings')
      .then((c) => {
        connection.current = c
        update((s) => ({ ...s, connection: c, busy: false }))
        schedule(500)
      })
      .catch((e) => update((s) => ({ ...s, busy: false, error: String(e) })))
    const wake = () => schedule(500)
    window.addEventListener('online', wake)
    window.addEventListener('focus', wake)
    return () => {
      clearTimeout(timer.current)
      window.removeEventListener('online', wake)
      window.removeEventListener('focus', wake)
    }
  }, [])
  useEffect(() => {
    if (!running.current && !failures.current) schedule(farm.village ? 450 : 1200)
  }, [tasks, goals, projects, farm.upgrades, farm.paused, farm.village])
  useEffect(() => {
    if (!blocked && deferred.current) schedule(150)
  }, [blocked])

  async function run(manual = false) {
    const config = connection.current
    if (!config || running.current) return
    clearTimeout(timer.current)
    running.current = true
    update((s) => ({ ...s, busy: true }))
    let delay = 30000
    const interrupted = new Error('Edits in progress')
    try {
      const done = await synchronize(
        {
          server: config.server,
          request: (action, body) => invoke('sync_request', { action, body }),
          current: () => ({ ...latest.current, checkpoint: checkpoint.current }),
          commit: async (next, change) => {
            const before = latest.current.data
            const after = change ? { ...before, ...change.doc } : before
            await persist(after, next, change?.backup ? before : undefined, change?.conflict)
            // The disk write is asynchronous too. A keystroke, undo or farm
            // tick can happen here. Re-read instead of installing stale data.
            if (before !== latest.current.data || (change && latest.current.blocked)) {
              await persist(latest.current.data, checkpoint.current)
              throw interrupted
            }
            checkpoint.current = next
            if (change) flushSync(() => latest.current.install(after))
          },
        },
        manual,
      )
      deferred.current = !done
      failures.current = 0
      if (!done) delay = latest.current.blocked ? 30000 : 250
      update((s) => ({
        ...s,
        busy: false,
        error: '',
        waiting: !done,
        last: done ? Date.now() : s.last,
        conflictAt: (checkpoint.current as Checkpoint | undefined)?.conflictAt,
      }))
    } catch (e) {
      if (e === interrupted) {
        delay = 500
        update((s) => ({ ...s, busy: false, waiting: true }))
      } else {
        delay = Math.min(300000, 5000 * 2 ** failures.current++)
        update((s) => ({ ...s, error: String(e), busy: false, waiting: false }))
      }
    } finally {
      running.current = false
      schedule(delay)
    }
  }
  async function connect(url: string, token: string, pair = false) {
    if (running.current) return false
    running.current = true
    update((s) => ({ ...s, busy: true, error: '' }))
    try {
      const c = await invoke<Connection | null>(pair ? 'pair' : 'sync_connect', { url, token })
      if (!c) {
        update((s) => ({ ...s, busy: false }))
        return false
      }
      connection.current = c
      update((s) => ({ ...s, busy: false, connection: c, last: undefined }))
      failures.current = 0
      schedule(0)
      return true
    } catch (e) {
      update((s) => ({ ...s, busy: false, error: String(e) }))
      return false
    } finally {
      running.current = false
    }
  }
  async function disconnect() {
    if (running.current) return
    clearTimeout(timer.current)
    running.current = true
    try {
      await invoke('sync_disconnect')
      connection.current = null
      update({ connection: null, busy: false, error: '' })
    } catch (e) {
      update((s) => ({ ...s, error: String(e) }))
      schedule(30000)
    } finally {
      running.current = false
    }
  }
  function reset() {
    checkpoint.current = undefined
    update((s) => ({ ...s, conflictAt: undefined }))
  }
  // Don't start a paid scene on an uncommitted branch of the farm.
  const saved = checkpoint.current as Checkpoint | undefined
  const published = saved?.base?.doc?.farm
  const villagePublished =
    saved?.server === state.connection?.server &&
    published?.started === farm.started &&
    published.turn === farm.turn &&
    published.village?.changed === farm.village?.changed &&
    published.village?.receipt?.id === farm.village?.receipt?.id &&
    published.village?.plan?.id === farm.village?.plan?.id
  return { ...state, failure, villagePublished, connect, disconnect, reset, now: () => run(true) }
}
export type SyncStatus = ReturnType<typeof useSync>
