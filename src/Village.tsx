import { useEffect, useState } from 'react'
import { BookOpen, ChevronRight, Feather, Mail, UsersRound } from 'lucide-react'
import { z } from 'zod'
import type { Farm } from './farm'
import { iconStyle } from './game/art'
import { actionName, cast, beat, type Beat } from './game/village'
import { Picker } from './Picker'
import { villageRequest, type VillageStatus } from './useVillage'
import './village.css'

function Portrait({ name }: { name: string }) {
  const i = cast.findIndex((c) => c.name === name)
  return (
    <i
      className="v-portrait"
      style={iconStyle(i > 4 ? 'horizons' : 'people', i ? 12 + ((i - 1) % 4) : 0)}
    />
  )
}
const page = z.object({
  entries: z.array(z.object({ id: z.int(), turn: z.int(), beat, text: z.string() })),
  more: z.boolean(),
})
type Page = z.infer<typeof page>
function Moment({ b, text }: { b: Beat; text?: string }) {
  return (
    <article className="v-moment">
      <Portrait name={b.actor} />
      <div>
        <strong>
          {b.actor}
          {b.to && <span> → {b.to}</span>}
        </strong>
        <small>{actionName(b.action)}</small>
        <p>“{b.line}”</p>
        {text && (
          <details>
            <summary>What happened</summary>
            <p>{text}</p>
          </details>
        )}
        {b.recalled.length > 0 && (
          <details>
            <summary>Memories recalled · {b.recalled.length}</summary>
            {b.recalled.map((memory, i) => (
              <p key={i}>{memory}</p>
            ))}
          </details>
        )}
      </div>
    </article>
  )
}
const options = [
  { value: '', label: 'Everyone', icon: <UsersRound size={16} /> },
  ...cast.map((c) => ({ value: c.name, label: c.name, icon: <Portrait name={c.name} /> })),
]
function Archive({ server, farm, revision }: { server: string; farm: number; revision: number }) {
  const [actor, pick] = useState('')
  const [pages, set] = useState<Page>()
  const [error, fail] = useState(false)
  const [busy, start] = useState(false)
  const [cursor, go] = useState<{ before?: number }>({})
  const latest = cursor.before ? 0 : revision
  useEffect(() => {
    let closed = false
    start(true)
    fail(false)
    if (!cursor.before) set(undefined)
    villageRequest(server, farm, { op: 'history', actor, ...cursor })
      .then((data) => {
        const result = page.parse(data)
        if (!closed)
          set((previous) =>
            !cursor.before
              ? result
              : { ...result, entries: [...(previous?.entries ?? []), ...result.entries] },
          )
      })
      .catch(() => {
        if (!closed) fail(true)
      })
      .finally(() => {
        if (!closed) start(false)
      })
    return () => {
      closed = true
    }
  }, [server, farm, actor, cursor, latest])
  return (
    <section className="v-archive">
      <div className="v-row">
        <strong>
          <BookOpen size={16} /> Memory book
        </strong>
        <Picker
          label="Read memories of"
          value={actor}
          options={options}
          onChange={(value) => {
            go({})
            pick(value)
          }}
        />
      </div>
      {pages?.entries.map((e) => (
        <Moment key={e.id} b={e.beat} text={e.text} />
      ))}
      {error ? (
        <button className="subtle" onClick={() => go({ ...cursor })}>
          Couldn’t load memories · Retry
        </button>
      ) : busy ? (
        <p className="explain">Opening the memory book…</p>
      ) : pages?.more ? (
        <button className="subtle" onClick={() => go({ before: pages.entries.at(-1)!.id })}>
          Read earlier memories
        </button>
      ) : !pages?.entries.length ? (
        <p className="explain">The first page will appear when a scene finishes.</p>
      ) : null}
    </section>
  )
}
export function VillageLink({ farm, open }: { farm: Farm; open: () => void }) {
  const b = farm.village?.plan?.beats[1]
  return (
    <button className="v-link" onClick={open}>
      {b ? <Portrait name={b.actor} /> : <Mail size={21} />}
      <span>
        <strong>Village memories</strong>
        <small>
          {b
            ? b.actor + ' · “' + b.line + '”'
            : farm.village?.enabled
              ? 'See the valley’s latest stories'
              : 'Meet the cast and turn on living stories'}
        </small>
      </span>
      <ChevronRight size={16} />
    </button>
  )
}
export function Village({ farm, service }: { farm: Farm; service: VillageStatus }) {
  const { server, toggle, usage, status, ready, message, checking } = service
  const v = farm.village
  const stats = farm.world.stats
  const helped = cast.slice(1).filter((c) => stats['table' + c.name])
  const plan = v?.plan
  useEffect(() => {
    if (server && v) void service.refresh().catch(() => {})
  }, [server, !!v, plan?.id])
  return (
    <>
      <section className="v-card">
        <div className="v-row">
          <strong>
            <Feather size={17} /> Living stories
          </strong>
          <button
            className="subtle"
            disabled={checking || (!v?.enabled && !ready)}
            onClick={() => void toggle()}
          >
            {checking ? 'Connecting…' : v?.enabled ? 'Turn off' : 'Turn on'}
          </button>
        </div>
        {v?.enabled ? (
          <p role="status">{status}</p>
        ) : (
          <>
            <p>
              Pip and eight neighbors can remember their days, exchange letters and plan supper together.
            </p>
            <p>
              Each action uses a paid Inkling 2 Mini call. Your village server sends game details and
              memories to OpenRouter. Tasks and chats stay out of the story.
            </p>
            <p>
              Update every synced device to 0.11 or later before turning this on. Older versions will
              pause sync.
            </p>
            {(!ready || message) && (
              <p role="status">
                {message ||
                  (server
                    ? 'Waiting for sync.'
                    : 'Connect a sync server with village support in Settings.')}
              </p>
            )}
          </>
        )}
        {usage && (
          <small>
            Today · {usage.used} / {usage.limit} calls · ${usage.cost.toFixed(4)} USD · resets at
            midnight UTC
          </small>
        )}
        {plan && (
          <div className="v-live">
            {plan.beats.map((b) => (
              <Moment key={b.actor} b={b} />
            ))}
          </div>
        )}
      </section>
      {v && (
        <>
          <section className="v-table">
            <div className="v-row">
              <strong>The long table</strong>
              <small>
                {helped.length} of 8 ready · {stats.suppers || 0} suppers
              </small>
            </div>
            <div>
              {cast.slice(1).map((c) => (
                <span title={c.job} key={c.name} data-ready={!!stats['table' + c.name]}>
                  <Portrait name={c.name} />
                  {c.name}
                </span>
              ))}
            </div>
          </section>
          {server && (
            <Archive
              key={farm.started}
              server={server}
              farm={farm.started}
              revision={v.receipt?.turn ?? farm.turn}
            />
          )}
        </>
      )}
    </>
  )
}
