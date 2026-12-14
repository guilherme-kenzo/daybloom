import { invoke as tauri, isTauri } from '@tauri-apps/api/core'

type Native = { postMessage(payload: string): void; onmessage?: (e: MessageEvent<string>) => void }
const native =
  typeof window !== 'undefined' && (window as Window & { DaybloomNative?: Native }).DaybloomNative
export const android = !!native
export { isTauri }
let serial = 0
const pending = new Map<number, { resolve: (value: any) => void; reject: (error: string) => void }>()
if (native) {
  document.documentElement.classList.add('android')
  native.onmessage = ({ data }) => {
    const { id, value, error, event } = JSON.parse(data)
    if (event) return window.dispatchEvent(new CustomEvent('daybloom:' + event, { detail: value }))
    const callback = pending.get(id)
    pending.delete(id)
    if (error) callback?.reject(error)
    else callback?.resolve(value)
  }
}
export function invoke<T = unknown>(method: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!native) return tauri<T>(method, args)
  return new Promise((resolve, reject) => {
    const id = ++serial
    pending.set(id, { resolve, reject })
    try {
      native.postMessage(JSON.stringify({ id, method, args }))
    } catch (e) {
      pending.delete(id)
      reject(e)
    }
  })
}
export const touchLayout = () => android || window.matchMedia('(max-width: 760px)').matches
