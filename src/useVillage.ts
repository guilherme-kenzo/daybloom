import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { z } from 'zod'
import { invoke } from './bridge'
import { advance } from './farm'
import type { Data } from './model'
import { Routine } from './game/autoplay'
import { agencyJob, perception } from './game/agency'
import { focus, names } from './game/residents'
import { approved, planSchema, type Plan } from './game/village'
import type { SyncStatus } from './useSync'

export function villageRequest(server: string, farm: number, body: object) {
  return invoke('sync_request', { action: 'village', body: { ...body, server, farm } })
}

function valid(f: Data['farm'], plan: Plan) {
  return plan.version === 2
    ? agencyJob(f, plan)
    : !f.village?.life && approved(plan, new Routine(f).options())
}
const result = z.object({
  state: z.enum(['ready', 'saved', 'limit', 'thinking', 'resting']),
  plan: planSchema.optional(),
})
const meter = z.object({
  state: z.literal('ready'),
  limit: z.int().positive(),
  used: z.int().nonnegative(),
  cost: z.number().nonnegative(),
})
export function useVillage(data: Data, set: Dispatch<SetStateAction<Data>>, sync: SyncStatus) {
  const { farm } = data
  const { started, village: v, paused, turn } = farm
  const server = sync.connection?.server
  const ready = !!server && !!sync.last && !sync.error
  const published = sync.villagePublished
  const [message, tell] = useState('')
  const [checking, check] = useState(false)
  const [usage, show] = useState<z.infer<typeof meter>>()
  const [attempt, retry] = useState(0)
  const [visible, watch] = useState(!document.hidden)
  useEffect(() => {
    const onChange = () => watch(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  // Never use a previous workspace's last connection to enable paid calls.
  useEffect(() => {
    tell('')
    show(undefined)
  }, [server, started])
  async function refresh() {
    if (!server) return
    const status = meter.parse(await villageRequest(server, started, { op: 'status' }))
    show(status)
    return status
  }
  async function toggle() {
    const enable = !v?.enabled
    if (checking || (enable && !ready)) return
    check(true)
    try {
      if (enable && !(await refresh())) return
      set((d) => {
        if (d.farm.started !== started || d.farm.village?.changed !== v?.changed) return d
        const now = Date.now()
        const f = advance(d.farm, now)
        return {
          ...d,
          farm: {
            ...f,
            elapsed: 0,
            village: {
              enabled: enable,
              changed: Math.max(now, (v?.changed ?? 0) + 1),
              life: f.village?.life,
              receipt: f.village?.receipt,
            },
          },
        }
      })
      tell('')
    } catch {
      tell('This sync server could not reach the village. Try again later.')
    } finally {
      check(false)
    }
  }
  const pending = v?.receipt
  useEffect(() => {
    if (
      !server ||
      !ready ||
      !published ||
      !visible ||
      !v ||
      (!pending && (!v.enabled || paused || v.plan))
    )
      return
    let stopped = false
    let timeout: ReturnType<typeof setTimeout>
    const later = (text: string, ms: number) => {
      if (stopped) return
      tell(text)
      timeout = setTimeout(() => retry((i) => i + 1), ms)
    }
    async function run() {
      try {
        const payload = pending
          ? { op: 'confirm', receipt: pending }
          : { op: 'plan', scene: perception(farm) }
        const response = result.parse(await villageRequest(server!, started, payload))
        if (stopped) return
        if (response.state === 'thinking') return later('The valley is thinking…', 2500)
        if (response.state === 'limit')
          return later('Daily call limit reached. The village rests until midnight UTC.', 600000)
        if (response.state === 'resting')
          return later('The model is resting. Daybloom will retry.', 60000)
        const plan = response.plan
        if (pending ? response.state !== 'saved' : !plan || plan.turn !== turn || !valid(farm, plan))
          return later('Waiting for the same farm on all devices.', 30000)
        tell('')
        set((d) => {
          const f = d.farm,
            current = f.village
          if (
            f.started !== started ||
            f.turn !== turn ||
            !current ||
            current.changed !== v?.changed ||
            current.plan ||
            current.receipt?.id !== pending?.id
          )
            return d
          if (pending) return { ...d, farm: { ...f, village: { ...current, receipt: undefined } } }
          if (!plan || f.paused || !valid(f, plan)) return d
          return { ...d, farm: { ...f, last: Date.now(), elapsed: 0, village: { ...current, plan } } }
        })
      } catch {
        later('Waiting for the village server. Your farm will resume automatically.', 30000)
      }
    }
    timeout = setTimeout(() => void run(), 100)
    return () => {
      stopped = true
      clearTimeout(timeout)
    }
  }, [
    server,
    ready,
    published,
    started,
    turn,
    v?.changed,
    v?.enabled,
    v?.plan?.id,
    pending?.id,
    paused,
    attempt,
    visible,
  ])
  const status =
    (!ready || !published) && v?.enabled
      ? 'Waiting for sync to reconnect.'
      : message ||
        (paused
          ? 'Farm paused'
          : pending
            ? 'Saving memories…'
            : v?.plan
              ? 'In the valley'
              : names[focus(farm)] + ' is thinking…')
  return { toggle, refresh, checking, server, usage, ready, status, message }
}
export type VillageStatus = ReturnType<typeof useVillage>
