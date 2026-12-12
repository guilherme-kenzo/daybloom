import { useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { ArrowUp, Check, LoaderCircle, Plug, Square, Sparkles } from 'lucide-react'
import { desktop } from './storage'
import { day, type Change, type Data } from './model'
import { preparePlan, describe } from './agent'
import { Pixel } from './FarmView'

type Message = { from: 'you' | 'pip'; text: string }
export function Assistant({
  data,
  apply,
  close,
}: {
  data: Data
  apply: (changes: Change[]) => void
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
  const scroll = () => requestAnimationFrame(() => feed.current?.scrollTo(0, feed.current.scrollHeight))
  async function ask() {
    if (working || !value.trim()) return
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
      const plan = preparePlan(result, data, today)
      setChanges(plan.changes)
      setMessages([...history, { from: 'pip', text: plan.message }])
    } catch (e) {
      setError(String(e))
      setValue(value)
    } finally {
      setWorking(false)
      scroll()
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
              setMessages([...messages, { from: 'you', text: 'Discarded the proposed changes.' }])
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
                  onClick={() => void invoke('cancel_agent')}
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
              ? 'Uses your Codex configuration and its MCP servers. The shell is read-only. External tools can act before task review.'
              : 'Uses your signed-in Codex CLI. Sending shares your tasks, goals and this chat with Codex. Review changes before applying.'}
          </small>
        </>
      ) : (
        <p className="hint">Open the Daybloom desktop app to use your Codex subscription.</p>
      )}
    </div>
  )
}
