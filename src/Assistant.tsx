import { useLayoutEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { ArrowUp, Check, LoaderCircle, Plug, Square, Sparkles } from 'lucide-react'
import { desktop } from './storage'
import { day, labelDate, shortTime, type Change, type Data } from './model'
import { preparePlan, describe } from './agent'
import { Pixel } from './FarmView'

type Message = {
  from: 'you' | 'pip'
  text: string
  created?: { id: string; title: string; schedule: string }[]
}
export function Assistant({
  data,
  apply,
  setEditing,
  close,
}: {
  data: Data
  apply: (changes: Change[], message?: string) => void
  setEditing: (busy: boolean) => void
  close: () => void
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [value, setValue] = useState('')
  const [changes, setChanges] = useState<Change[]>([])
  const [working, setWorking] = useState(false)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState('')
  const feed = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const pending = useRef(false)
  const commit = useRef(apply)
  // The farm keeps advancing while Codex works. Use the latest workspace,
  // and never commit a late result after Stop or closing the dialog.
  useLayoutEffect(() => {
    commit.current = apply
  }, [apply])
  useLayoutEffect(
    () => () => {
      pending.current = false
    },
    [],
  )
  useLayoutEffect(() => {
    setEditing(working || changes.length > 0)
  }, [working, changes.length, setEditing])
  const scroll = () => requestAnimationFrame(() => feed.current?.scrollTo(0, feed.current.scrollHeight))
  async function ask() {
    if (working || pending.current || !value.trim()) return
    pending.current = true
    setError('')
    setChanges([])
    setWorking(true)
    const history: Message[] = [...messages, { from: 'you', text: value.trim() }]
    setMessages(history)
    setValue('')
    scroll()
    const today = day()
    const context = JSON.stringify({
      today,
      tomorrow: day(new Date(), 1),
      localTime: new Date().toLocaleTimeString(),
      goals: data.goals,
      projects: data.projects.map((p) => p.name),
      tasks: data.tasks.map((t) => ({
        ...t,
        project: data.projects.find((p) => p.id === t.project)?.name || '',
      })),
      conversation: messages.slice(-8),
      request: value.trim(),
    })
    try {
      const result = await invoke<string>('ask_agent', { context, connected })
      if (!pending.current) throw new Error('Request stopped.')
      const plan = preparePlan(result, data, today)
      const reply: Message = { from: 'pip', text: plan.message }
      if (plan.creates.length) {
        reply.created = plan.creates.map(({ task }) => ({
          id: task.id,
          title: task.title,
          schedule: [
            task.date ? labelDate(task.date) : 'No date',
            task.time && shortTime(task.time),
            data.projects.find((project) => project.id === task.project)?.name,
          ]
            .filter(Boolean)
            .join(' · '),
        }))
        commit.current(plan.creates, plan.creates.length === 1 ? 'Task created' : 'Tasks created')
      }
      setChanges(plan.review)
      setMessages([...history, reply])
    } catch (e) {
      setError(String(e))
      setValue(value)
    } finally {
      pending.current = false
      setWorking(false)
      scroll()
      requestAnimationFrame(() => input.current?.focus())
    }
  }
  return (
    <div className="assistant">
      <div className="conversation" ref={feed}>
        {!messages.length && (
          <div className="greeting">
            <Pixel name="farmer" size={54} />
            <h2>How can I help?</h2>
            <p>Ask Pip to organize tasks, set a goal or plan your day.</p>
            {[
              'Plan my day around my daily goal',
              'Move unfinished tasks to tomorrow',
              'Add a high priority task to call the dentist at 3 PM',
            ].map((q) => (
              <button
                className="suggestion"
                key={q}
                onClick={() => {
                  setValue(q)
                  input.current?.focus()
                }}
              >
                <Sparkles size={14} />
                {q}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div className={'message ' + m.from} key={i}>
            {m.text}
            {m.created && (
              <div className="created-tasks" role="status">
                <div>
                  <Check size={14} /> Created{' '}
                  {m.created.length === 1 ? '1 task' : m.created.length + ' tasks'}
                </div>
                {m.created.map((task) => (
                  <div key={task.id}>
                    <strong>{task.title}</strong>
                    <small>{task.schedule}</small>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {working && (
          <div className="row hint">
            <LoaderCircle size={16} className="spin" /> Working with Codex…
          </div>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {changes.map((c, i) => {
          const [action, title, details] = describe(c, data)
          return (
            <div key={i} className="plan-item">
              <small className={action === 'Delete' ? 'danger' : ''}>{action}</small>
              <strong>{title}</strong>
              {details && <small>{details}</small>}
            </div>
          )
        })}
      </div>
      {changes.length > 0 && (
        <div className="actions">
          <button
            className="subtle"
            onClick={() => {
              setChanges([])
              setMessages([...messages, { from: 'you', text: 'Discarded the pending changes.' }])
            }}
          >
            Discard
          </button>
          <button
            className="primary"
            onClick={() => {
              apply(changes)
              close()
            }}
          >
            <Check size={16} />
            Apply {changes.length} {changes.length === 1 ? 'change' : 'changes'}
          </button>
        </div>
      )}
      {desktop ? (
        <>
          <div className="prompt">
            <textarea
              disabled={working}
              rows={2}
              value={value}
              ref={input}
              autoFocus
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  void ask()
                }
              }}
              placeholder="Ask Pip anything about your tasks…"
            />
            <div className="row">
              <button
                className={'tool-mode ' + (connected ? 'active' : '')}
                onClick={() => setConnected(!connected)}
                disabled={working}
              >
                <Plug size={15} />
                {connected ? 'MCP & CLI enabled' : 'MCP & CLI off'}
              </button>
              {working ? (
                <button
                  className="primary"
                  aria-label="Stop"
                  onClick={() => {
                    pending.current = false
                    void invoke('cancel_agent')
                  }}
                >
                  <Square size={15} />
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={!value.trim()}
                  aria-label="Send"
                  onClick={() => void ask()}
                >
                  <ArrowUp size={17} />
                </button>
              )}
            </div>
          </div>
          <small className="disclosure">
            {connected
              ? 'Uses your Codex configuration and MCP servers. The shell is read-only. External tools can act immediately.'
              : 'Your signed-in Codex CLI receives your tasks, goals and this chat.'}{' '}
            New tasks are added automatically. You review other changes.
          </small>
        </>
      ) : (
        <p className="hint">Open the Daybloom desktop app to use your Codex subscription.</p>
      )}
    </div>
  )
}
