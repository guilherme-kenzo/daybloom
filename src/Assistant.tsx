import { useDictation } from './Dictation'
import { Bubble, ChatLibrary } from './ChatViews'
import { useLayoutEffect, useRef, useState } from 'react'
import { android, invoke, touchLayout } from './bridge'
import {
  ArrowUp,
  Check,
  ChevronUp,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Plug,
  Plus,
  SlidersHorizontal,
  Square,
  Sparkles,
  X,
} from 'lucide-react'
import { desktop } from './storage'
import { day, type Change, type Data } from './model'
import { preparePlan } from './agent'
import { Pixel } from './FarmView'
import { ProfileError, ProfileOptions, usePipProfile } from './PipProfile'
import { completeTurn, recent, resolveReview, reviewCurrent, type Message } from './chats'
import { usePipChats } from './usePipChats'

const compactKey = 'daybloom.pip.compact'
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
  const history = usePipChats()
  const { chat } = history
  const [sending, setSending] = useState<Message | null>(null)
  const [compact, setCompact] = useState(
    () => touchLayout() || localStorage.getItem(compactKey) === 'true',
  )
  const access = usePipProfile()
  const [customize, setCustomize] = useState(false)
  const [error, setError] = useState('')
  const feed = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const pending = useRef(false)
  const commit = useRef(apply)
  const working = !!sending
  const voice = useDictation((text) =>
    history.edit([chat.draft.trimEnd(), text].filter(Boolean).join(' ')),
  )
  const locked = working || history.busy || voice.listening
  const canSend = !!access.profile && !access.busy && !access.error && !!chat.draft.trim() && !locked
  const changes = chat.pending?.changes
  const stale = !!changes && !reviewCurrent(chat, data)

  // Farm ticks continue while Pip is working. Use the latest commit function,
  // and don't let a late reply mutate the workspace after Stop or Close.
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
    setEditing(working)
  }, [working, setEditing])
  useLayoutEffect(() => {
    if (!locked && !customize && !touchLayout()) input.current?.focus()
  }, [locked, customize, chat.id, compact])
  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight + 2, 106) + 'px'
  }, [chat.draft, working, compact, customize])
  useLayoutEffect(() => {
    const el = feed.current
    if (!el || customize) return
    // Start long replies at their first line instead of skipping to the end.
    const last = el.lastElementChild as HTMLElement | null
    el.scrollTop = last && last.clientHeight > el.clientHeight ? last.offsetTop : el.scrollHeight
  }, [chat.id, chat.messages.length, working, customize, error, compact])

  function resetView() {
    setCustomize(false)
    setError('')
  }

  async function ask() {
    if (!canSend || pending.current) return
    const user: Message = { from: 'you', text: chat.draft.trim(), at: Date.now() }
    pending.current = true
    setSending(user)
    setCustomize(false)
    setError('')
    // Keep the draft until a validated reply arrives. Stopped or failed
    // requests never enter the conversation sent on later turns.
    void history.flush()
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
      conversation: recent(chat),
      pendingReview: stale ? 'outdated' : changes,
      request: user.text,
    })
    try {
      const result = await invoke<string>('ask_agent', { context, profile: access.profile })
      if (!pending.current) throw Error('Request stopped.')
      const plan = preparePlan(result, data, today)
      const next = completeTurn(chat, user, plan, data)
      if (plan.creates.length)
        commit.current(plan.creates, plan.creates.length === 1 ? 'Task created' : 'Tasks created')
      history.update(next)
    } catch (e) {
      setError(String(e))
    } finally {
      pending.current = false
      setSending(null)
    }
  }

  function resolve(accept: boolean) {
    if (!changes || locked) return
    if (accept) {
      if (!reviewCurrent(chat, data)) return
      apply(changes)
    }
    history.update(resolveReview(chat, accept ? 'applied' : 'discarded'))
    input.current?.focus()
  }

  return (
    <div className={'pip-shell ' + (compact ? 'pip-compact' : 'wide')}>
      {desktop && !compact && (
        <ChatLibrary
          history={history}
          locked={locked}
          reset={() => {
            if (touchLayout()) setCompact(true)
            resetView()
          }}
        />
      )}
      <div className="chat-pane">
        <header className="chat-header">
          <h2>Ask Pip</h2>
          {desktop && compact && (
            <button
              className="icon"
              title="New chat"
              aria-label="New chat"
              disabled={locked}
              onClick={() => {
                resetView()
                void history.open()
              }}
            >
              <Plus size={18} />
            </button>
          )}
          {desktop && (
            <button
              className="text-button"
              title={compact ? 'Open chats' : 'Compact view'}
              onClick={() => {
                if (!touchLayout()) localStorage.setItem(compactKey, String(!compact))
                setCompact(!compact)
              }}
            >
              {compact ? <Maximize2 size={15} /> : <Minimize2 size={15} />}
              {touchLayout() ? (compact ? 'Chats' : 'Back') : compact ? 'Open chats' : 'Compact view'}
            </button>
          )}
          <button className="icon" onClick={close} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        {customize && (
          <div className="chat-options">
            <ProfileOptions access={access} />
          </div>
        )}
        <div
          className="conversation"
          ref={feed}
          hidden={customize}
          role="log"
          aria-label="Conversation"
          aria-live="polite"
        >
          {!chat.messages.length && !sending && !history.busy && (
            <div className="greeting">
              <Pixel name="farmer" size={56} />
              <h2>What’s on your mind?</h2>
              <p>Talk through an idea, plan your day or add a task.</p>
              {[
                'Help me break down a project',
                access.profile?.enabled &&
                access.profile.calendar &&
                access.available.includes('calendar')
                  ? 'Check my calendar and find a free hour tomorrow'
                  : 'Plan my day around my daily goal',
                'Add a high priority task to call the dentist at 3 PM',
              ].map((q) => (
                <button
                  className="suggestion"
                  key={q}
                  onClick={() => {
                    history.edit(q)
                    input.current?.focus()
                  }}
                >
                  <Sparkles size={14} />
                  {q}
                </button>
              ))}
            </div>
          )}
          {chat.messages.map((m, i) => (
            <Bubble key={chat.id + i} message={m} />
          ))}
          {sending && (
            <>
              <Bubble message={sending} />
              <div className="thinking">
                <Pixel name="farmer" size={28} />
                <LoaderCircle size={15} className="spin" />
                Pip is thinking…
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
        <div className="chat-footer">
          {history.error && (
            <div className="error" role="alert">
              {history.error}
              {history.dirty && (
                <button className="text-button" onClick={() => void history.flush()}>
                  Retry save
                </button>
              )}
            </div>
          )}
          {desktop ? (
            <>
              <ProfileError access={access} />
              {!customize && changes && (
                <div className="chat-actions">
                  {stale ? (
                    <span>These items changed. Ask Pip for an updated proposal.</span>
                  ) : (
                    <button
                      className="text-button"
                      onClick={() => {
                        const review =
                          feed.current?.querySelector<HTMLDetailsElement>('.chat-review.pending')
                        if (review) {
                          review.open = true
                          review.scrollIntoView({ block: 'start' })
                        }
                      }}
                    >
                      <ChevronUp size={14} />
                      Review
                    </button>
                  )}
                  <button className="subtle" disabled={locked} onClick={() => resolve(false)}>
                    Discard
                  </button>
                  <button className="primary" disabled={locked || stale} onClick={() => resolve(true)}>
                    <Check size={16} />
                    Apply {changes.length} {changes.length === 1 ? 'change' : 'changes'}
                  </button>
                </div>
              )}
              {desktop && voice.controls}
              <div className="prompt">
                <textarea
                  disabled={locked}
                  rows={1}
                  value={working ? '' : chat.draft}
                  ref={input}
                  autoFocus={!touchLayout()}
                  onChange={(e) => history.edit(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      void ask()
                    }
                  }}
                  placeholder="Ask Pip anything about your tasks…"
                />
                <div className="row">
                  <div className="pip-controls" hidden={android && !access.profile}>
                    <button
                      className={'tool-mode ' + (access.profile?.enabled ? 'active' : '')}
                      onClick={() => access.toggle('enabled')}
                      aria-pressed={access.profile?.enabled ?? false}
                      title="Toggle MCP integrations"
                      disabled={working || access.busy || !access.profile}
                    >
                      <Plug size={15} />
                      {access.label}
                    </button>
                    <button
                      className={'tool-mode ' + (customize ? 'active' : '')}
                      disabled={working || !access.profile}
                      aria-expanded={customize}
                      aria-label="Customize Pip profile"
                      title="Customize Pip profile"
                      onClick={() => setCustomize(!customize)}
                    >
                      <SlidersHorizontal size={15} />
                      {customize ? 'Done' : 'Profile'}
                    </button>
                    {access.profile?.shell && <small>Shell on</small>}
                  </div>
                  {desktop && !working && !history.busy && voice.button}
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
                      disabled={!canSend}
                      aria-label="Send"
                      onClick={() => void ask()}
                    >
                      <ArrowUp size={17} />
                    </button>
                  )}
                </div>
              </div>
              <small className="disclosure">
                Codex receives your tasks, goals and recent messages. New tasks are added immediately.
              </small>
            </>
          ) : (
            <p className="hint">Open the Daybloom desktop app to use your Codex subscription.</p>
          )}
        </div>
      </div>
    </div>
  )
}
