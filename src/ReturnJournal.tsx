import { useEffect, useRef, useState } from 'react'
import { BookOpen, ChevronRight, X } from 'lucide-react'
import { advance, type Farm } from './farm'
import { idleAfter, visit, recap, type Visit, type Chapter } from './absence'
import './returns.css'

type Ledger = { last: Visit; pages: Chapter[]; unread: boolean }
const key = 'daybloom.visits.v1'
function read(farm: Farm): Ledger {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null') as Ledger | null
    if (
      saved?.last?.farm === farm.started &&
      Number.isFinite(saved.last.at) &&
      saved.last.at <= Date.now() &&
      Array.isArray(saved.pages) &&
      saved.pages.every(
        (p) =>
          Number.isFinite(p.from) &&
          Number.isFinite(p.until) &&
          Array.isArray(p.lines) &&
          p.lines.every((t) => typeof t === 'string'),
      )
    )
      return saved
  } catch {
    /* A missing device history must never prevent opening the planner. */
  }
  return { last: visit(farm, Date.now()), pages: [], unread: false }
}

export function useReturnJournal(farm: Farm) {
  const [seed] = useState(() => read(farm))
  const book = useRef(seed)
  const [ledger, display] = useState(seed)
  const [idle, setIdle] = useState(false)
  const latest = useRef(farm)
  latest.current = farm
  function store() {
    try {
      localStorage.setItem(key, JSON.stringify(book.current))
    } catch {
      /* Optional on this device. */
    }
  }
  function dismiss() {
    book.current = { ...book.current, unread: false }
    display(book.current)
    store()
  }
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, reveal: ReturnType<typeof setTimeout>
    let stored = 0,
      lastInput = 0
    const leave = () => {
      setIdle(true)
      clearTimeout(timer)
      lastInput = 0
      store()
    }
    function active(event?: Event) {
      if (document.hidden) return
      const now = Date.now()
      if (event && event.type !== 'focus' && now - lastInput < 500 && now >= lastInput) return
      lastInput = now
      const prev = book.current.last
      const f = latest.current
      const returned = now - prev.at >= idleAfter
      const snapshot = returned ? advance(f, now) : f
      const summary = returned ? recap(prev, snapshot, now) : null
      if (prev.farm !== f.started) {
        book.current = { last: visit(f, now), pages: [], unread: false }
        display(book.current)
      } else if (summary) {
        book.current = {
          last: visit(snapshot, now),
          pages: [summary, ...book.current.pages].slice(0, 10),
          unread: true,
        }
        // Don't move controls under a finger during the first tap back.
        clearTimeout(reveal)
        reveal = setTimeout(() => display(book.current), 350)
      } else book.current.last = visit(f, now)
      setIdle(false)
      if (!stored || summary || now - stored >= 10000) {
        store()
        stored = now
      }
      clearTimeout(timer)
      timer = setTimeout(() => setIdle(true), idleAfter)
    }
    const visibility = () => (document.hidden ? leave() : active())
    visibility()
    const events = [
      'pointerdown',
      'keydown',
      'input',
      'wheel',
      'touchmove',
      'focus',
      'pageshow',
      'daybloom:shortcut',
    ]
    for (const name of events) window.addEventListener(name, active, { passive: true })
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('blur', leave)
    window.addEventListener('pagehide', leave)
    return () => {
      clearTimeout(timer)
      clearTimeout(reveal)
      store()
      for (const name of events) window.removeEventListener(name, active)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('blur', leave)
      window.removeEventListener('pagehide', leave)
    }
  }, [farm.started])
  return { idle, unread: ledger.unread, pages: ledger.pages, dismiss }
}

export function ReturnNotice({ open, dismiss }: { open: () => void; dismiss: () => void }) {
  return (
    <div className="return-notice">
      <button onClick={open}>
        <BookOpen size={17} />
        While you were away
        <ChevronRight size={16} />
      </button>
      <button aria-label="Dismiss recap" onClick={dismiss}>
        <X size={16} />
      </button>
    </div>
  )
}
const date = (ms: number) =>
  new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
export function ReturnPages({ pages, idle }: { pages: Chapter[]; idle: boolean }) {
  return (
    <div className="recaps">
      <h3>
        While you were away <small>{idle ? 'Idle' : 'Active'}</small>
      </h3>
      {!pages.length && (
        <p>
          After five quiet minutes or more, highlights from Pip’s adventures will appear here when you
          return.
        </p>
      )}
      {pages.map((page, index) => (
        <details key={page.until} open={index === 0}>
          <summary>
            {date(page.from)} · {Math.max(1, Math.round((page.until - page.from) / 60000))} min away
          </summary>
          <ul>
            {page.lines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  )
}
