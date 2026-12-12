import { useLayoutEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { desktop } from './storage'
import { draft, newChat, parseChat, type Chat, type Summary } from './chats'

// Keep disk operations in order, including a close immediately followed by a reopen.
const activeKey = 'daybloom.pip.active'
let queue = Promise.resolve()
function serial<T>(run: () => Promise<T>) {
  const result = queue.then(run)
  queue = result.then(
    () => {},
    () => {},
  )
  return result
}

const unsaved = new Map<string, Chat>()
const summary = ({ id, title, updated }: Chat): Summary => ({ id, title, updated })
const empty = (chat: Chat) => !chat.messages.length && !chat.draft.trim()
const first = (rows: Summary[], chat: Chat) => {
  const rest = rows.filter((r) => r.id !== chat.id)
  return empty(chat) ? rest : [summary(chat), ...rest]
}

export function usePipChats() {
  const [chat, setChat] = useState(newChat)
  const [index, setIndex] = useState<Summary[]>([])
  const [busy, setBusy] = useState(desktop)
  const [error, report] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const current = useRef(chat)
  const mounted = useRef(false)

  function select(next: Chat) {
    localStorage.setItem(activeKey, next.id)
    current.current = next
    setChat(next)
    report(unsaved.has(next.id) ? 'This chat has unsaved changes.' : '')
  }

  async function flush() {
    clearTimeout(timer.current)
    const saved = current.current
    if (!unsaved.has(saved.id)) return
    try {
      await serial(async () => {
        if (unsaved.get(saved.id) !== saved) return
        if (empty(saved)) await invoke('pip_chat_delete', { id: saved.id })
        else await invoke('pip_chat_save', { id: saved.id, raw: JSON.stringify(saved) })
        if (unsaved.get(saved.id) === saved) unsaved.delete(saved.id)
      })
      if (current.current === saved) report('')
    } catch {
      if (current.current === saved) report('Chat not saved. Check free space and try again.')
    }
  }

  function update(next: Chat, delay = false) {
    if (localStorage.getItem(activeKey) !== next.id) localStorage.setItem(activeKey, next.id)
    current.current = next
    unsaved.set(next.id, next)
    setChat(next)
    setIndex((rows) => first(rows, next))
    clearTimeout(timer.current)
    if (delay) timer.current = setTimeout(() => void flush(), 300)
    else void flush()
  }

  async function read(id: string) {
    const cached = unsaved.get(id)
    if (cached) return cached
    const raw = await serial(() => invoke<string>('pip_chat_read', { id }))
    return parseChat(raw, id)
  }

  useLayoutEffect(() => {
    if (!desktop) return
    mounted.current = true
    void (async () => {
      try {
        let rows = await serial(() => invoke<Summary[]>('pip_chat_index'))
        if (!mounted.current) return
        for (const chat of unsaved.values()) rows = first(rows, chat)
        setIndex(rows)
        const id = localStorage.getItem(activeKey) ?? rows[0]?.id
        const next = id && rows.some((r) => r.id === id) ? await read(id) : current.current
        if (mounted.current) select(next)
      } catch {
        report('Couldn’t open chat history. Saved files are unchanged.')
      } finally {
        setBusy(false)
      }
    })()
    const onHide = () => void flush()
    window.addEventListener('pagehide', onHide)
    return () => {
      mounted.current = false
      window.removeEventListener('pagehide', onHide)
      void flush()
    }
  }, [])

  async function open(id?: string) {
    if (busy || id === chat.id) return
    setBusy(true)
    try {
      await flush()
      const next = id ? await read(id) : newChat()
      if (mounted.current) select(next)
    } catch {
      report('Couldn’t open this chat. Its file is unchanged.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string) {
    if (busy) return
    setBusy(true)
    try {
      await flush()
      await serial(() => invoke('pip_chat_delete', { id }))
      unsaved.delete(id)
      setIndex((rows) => rows.filter((r) => r.id !== id))
      if (id === current.current.id) select(newChat())
    } catch {
      report('Couldn’t delete this chat. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return {
    chat,
    index,
    busy,
    error,
    open,
    remove,
    update,
    flush,
    edit: (text: string) => update(draft(current.current, text), true),
    dirty: unsaved.has(chat.id),
  }
}
