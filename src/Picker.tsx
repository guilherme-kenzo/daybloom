import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, CircleDashed, Folder, FolderMinus, ListFilter } from 'lucide-react'
import { statuses, statusNames, priorities, type Project } from './model'

export function Priority({ level }: { level: number }) {
  return (
    <span className={'bars p' + level} aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <i key={n} style={{ opacity: level >= n ? 1 : 0.3 }} />
      ))}
    </span>
  )
}
type Option<T> = { value: T; label: string; icon: ReactNode }
export const statusOptions = statuses.map((s) => ({
  value: s,
  label: statusNames[s],
  icon: <span className={'status ' + s}>{s === 'done' && <Check size={12} strokeWidth={3} />}</span>,
}))
export function projectOptions(projects: Project[], all = false): Option<string>[] {
  return [
    ...(all ? [{ value: '*', label: 'All projects', icon: <Folder size={16} /> }] : []),
    { value: '', label: 'No project', icon: <FolderMinus size={16} /> },
    ...projects.map((p) => ({
      value: p.id,
      label: p.name,
      icon: <i className="project-dot" style={{ background: p.color }} />,
    })),
  ]
}
export const priorityName = (level: number) => (level ? priorities[level] + ' priority' : 'No priority')
export function priorityOptions(all = false): Option<number>[] {
  return [
    ...(all ? [{ value: -1, label: 'All priorities', icon: <ListFilter size={16} /> }] : []),
    ...priorities.map((p, i) => ({
      value: i,
      label: all || !i ? priorityName(i) : p,
      icon: i ? <Priority level={i} /> : <CircleDashed size={16} />,
    })),
  ]
}

type Props<T> = {
  label: string
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  compact?: ReactNode
  className?: string
}

// Keep focus on the combobox. A popup in a native modal must share its
// top layer, while row pickers must escape the scrolling board.
export function Picker<T extends string | number>({
  label,
  options,
  value,
  onChange,
  compact,
  className = '',
}: Props<T>) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const search = useRef({ text: '', at: 0 })
  const [active, setActive] = useState(-1)
  const selected = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  )
  const current = options[selected]
  const open = active >= 0
  const index = Math.min(active, options.length - 1)
  const show = (i = selected) => {
    trigger.current?.focus({ preventScroll: true })
    setActive(i)
  }
  const close = () => {
    setActive(-1)
    search.current.text = ''
  }
  const pick = (i: number) => {
    close()
    trigger.current?.focus({ preventScroll: true })
    if (options[i].value !== value) onChange(options[i].value)
  }
  useLayoutEffect(() => {
    if (!open) return
    const el = menu.current!,
      button = trigger.current!
    const place = () => {
      const r = button.getBoundingClientRect()
      const gap = 6,
        edge = 10
      const below = innerHeight - r.bottom - gap - edge,
        above = r.top - gap - edge
      el.style.width = 'max-content'
      const width = Math.min(
        Math.max(r.width, 202, el.scrollWidth + 4),
        Math.min(Math.max(r.width, 320), innerWidth - edge * 2),
      )
      el.style.width = width + 'px'
      const down = below >= Math.min(el.scrollHeight + 2, 282) || below >= above
      el.style.maxHeight = Math.min(282, Math.max(0, down ? below : above)) + 'px'
      el.style.left = Math.max(edge, Math.min(r.left, innerWidth - edge - width)) + 'px'
      el.style.top = (down ? r.bottom + gap : r.top - gap - el.offsetHeight) + 'px'
    }
    const outside = (e: Event) => {
      if (!button.contains(e.target as Node) && !el.contains(e.target as Node)) close()
    }
    const scroll = (e: Event) => {
      if (e.target !== el && !el.contains(e.target as Node)) close()
    }
    place()
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', place)
    }
  }, [open])
  useLayoutEffect(() => {
    const list = menu.current,
      option = list?.children[index] as HTMLElement | undefined
    if (!list || !option) return
    const y = option.offsetTop
    if (y < list.scrollTop + 4) list.scrollTop = y - 4
    else if (y + option.offsetHeight > list.scrollTop + list.clientHeight - 4)
      list.scrollTop = y + option.offsetHeight - list.clientHeight + 4
  }, [index])
  function key(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return
    const k = e.key
    if (k === 'Tab') {
      if (open) close()
      return
    }
    if (k === 'Escape' && !open) return
    if (k === 'Escape') close()
    else if (
      k === 'Enter' ||
      (k === ' ' && (!open || !search.current.text || Date.now() - search.current.at > 700))
    ) {
      if (open) pick(index)
      else show()
    } else if (k === 'ArrowDown' || k === 'ArrowUp') {
      show(
        open
          ? Math.max(0, Math.min(options.length - 1, index + (k === 'ArrowDown' ? 1 : -1)))
          : selected,
      )
    } else if (k === 'Home' || k === 'End') show(k === 'Home' ? 0 : options.length - 1)
    else if (k.length === 1 && !e.altKey) {
      const now = Date.now(),
        letter = k.toLowerCase()
      const prev = now - search.current.at > 700 ? '' : search.current.text
      const prefix = prev === letter ? letter : prev + letter
      const start = prefix.length === 1 ? (open ? index : selected) + 1 : Math.max(index, 0)
      search.current = { text: prefix, at: now }
      for (let n = 0; n < options.length; n++) {
        const i = (n + start) % options.length
        if (options[i].label.toLowerCase().startsWith(prefix)) {
          show(i)
          break
        }
      }
    } else return
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <>
      <button
        type="button"
        ref={trigger}
        role="combobox"
        className={'picker ' + className}
        aria-label={label}
        aria-description={current.label}
        title={compact ? label + ' · ' + current.label : current.label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? id + '-' + index : undefined}
        onKeyDown={key}
        onClick={(e) => {
          e.stopPropagation()
          if (open) close()
          else show()
        }}
      >
        {compact ?? (
          <>
            <span aria-hidden className="option-icon">
              {current.icon}
            </span>
            <span className="picker-text">{current.label}</span>
            <ChevronDown size={15} />
          </>
        )}
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={id}
            role="listbox"
            aria-label={label}
            className="picker-menu"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => e.stopPropagation()}
          >
            {options.map((o, i) => (
              <div
                role="option"
                id={id + '-' + i}
                key={o.value}
                aria-selected={selected === i}
                data-active={index === i}
                onPointerMove={() => setActive(i)}
                onClick={() => pick(i)}
              >
                <span aria-hidden className="option-icon">
                  {o.icon}
                </span>
                <span>{o.label}</span>
                {selected === i && <Check aria-hidden size={16} />}
              </div>
            ))}
          </div>,
          trigger.current?.closest('dialog') ?? document.body,
        )}
    </>
  )
}
