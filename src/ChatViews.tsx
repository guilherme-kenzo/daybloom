import { memo, useState, useEffect } from 'react'
import { Check, Clock3, LockKeyhole, MessageCircle, Plus, Trash2 } from 'lucide-react'
import { day, labelDate } from './model'
import { Pixel } from './FarmView'
import type { Message } from './chats'
import type { usePipChats } from './usePipChats'

const reviewLabels = {
  pending: 'For review',
  applied: 'Applied',
  discarded: 'Discarded',
  replaced: 'Replaced by a later suggestion',
}
function stamp(at: number) {
  const date = new Date(at)
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return day(date) === day() ? time : labelDate(day(date)) + ' · ' + time
}

export const Bubble = memo(function Bubble({ message: m }: { message: Message }) {
  return (
    <article className={'turn ' + m.from}>
      {m.from === 'pip' && (
        <span className="pip-face">
          <Pixel name="farmer" size={27} />
        </span>
      )}
      <div>
        <div className="turn-label">
          <strong>{m.from === 'pip' ? 'Pip' : 'You'}</strong>
          <time dateTime={new Date(m.at).toISOString()}>{stamp(m.at)}</time>
        </div>
        <div className={'message ' + m.from}>
          <div>{m.text}</div>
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
          {m.review && (
            <details className={'chat-review ' + m.review.status} open={m.review.status === 'pending'}>
              <summary>
                {reviewLabels[m.review.status]} · {m.review.items.length}{' '}
                {m.review.items.length === 1 ? 'change' : 'changes'}
              </summary>
              {m.review.items.map(([action, title, details], i) => (
                <div key={i} className="plan-item">
                  <small className={action === 'Delete' ? 'danger' : ''}>{action}</small>
                  <strong>{title}</strong>
                  {details && <small>{details}</small>}
                </div>
              ))}
            </details>
          )}
        </div>
      </div>
    </article>
  )
})

export function ChatLibrary({
  history,
  locked,
  reset,
}: {
  history: ReturnType<typeof usePipChats>
  locked: boolean
  reset: () => void
}) {
  const { chat, index } = history
  const [query, setQuery] = useState('')
  const [deleting, setDeleting] = useState('')
  useEffect(() => {
    if (locked) setDeleting('')
  }, [locked])
  const filtered = query
    ? index.filter((row) => row.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    : index
  function switchChat(id?: string) {
    setDeleting('')
    setQuery('')
    reset()
    void history.open(id)
  }
  return (
    <section className="chat-library" aria-label="Chat history">
      <h3>
        <Clock3 size={16} />
        Chats
      </h3>
      <button className="new-chat" disabled={locked} onClick={() => switchChat()}>
        <Plus size={16} />
        New chat
      </button>
      {(index.length >= 5 || query) && (
        <input
          className="chat-filter"
          aria-label="Filter chats"
          type="search"
          value={query}
          placeholder="Filter chats…"
          onChange={(e) => {
            setQuery(e.target.value)
            setDeleting('')
          }}
        />
      )}
      <div className="chat-index">
        {!index.length && !history.busy && <p>Your conversations will appear here.</p>}
        {query && !filtered.length && <p>No matching chats.</p>}
        {filtered.map((row) =>
          deleting === row.id ? (
            <div key={row.id} className="chat-confirm">
              <strong>Delete this chat?</strong>
              <small>Your tasks will stay.</small>
              <div>
                <button className="subtle" disabled={locked} onClick={() => setDeleting('')}>
                  Cancel
                </button>
                <button
                  className="text-button danger"
                  disabled={locked}
                  onClick={() => {
                    setDeleting('')
                    if (row.id === chat.id) reset()
                    void history.remove(row.id)
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <div key={row.id} className={'chat-entry ' + (chat.id === row.id ? 'selected' : '')}>
              <button
                className="chat-link"
                disabled={locked}
                onClick={() => switchChat(row.id)}
                title={row.title}
                aria-current={chat.id === row.id ? 'true' : undefined}
                aria-label={row.title}
              >
                <MessageCircle size={14} />
                <span>
                  <strong>{row.title}</strong>
                  <small>{row.updated ? stamp(row.updated) : 'File unavailable'}</small>
                </span>
              </button>
              <button
                className="icon"
                disabled={locked}
                aria-label={'Delete chat ' + row.title}
                title="Delete chat"
                onClick={() => setDeleting(row.id)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ),
        )}
      </div>
      <small className="chat-local">
        <LockKeyhole size={13} />
        Saved on this device
      </small>
    </section>
  )
}
