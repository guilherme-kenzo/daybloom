import { useState } from 'react'
import { android, invoke } from './bridge'
import { Cloud, CloudCheck, CloudOff, FolderOpen, RefreshCw } from 'lucide-react'
import type { SyncStatus } from './useSync'

const when = (time: number) =>
  new Date(time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })

export function SyncSettings({ sync }: { sync: SyncStatus }) {
  const [expanded, toggle] = useState(false)
  const [url, setUrl] = useState('')
  const [token, setToken] = useState('')
  const [error, report] = useState('')
  const { connection, busy, last, waiting } = sync
  const Icon = sync.error ? CloudOff : connection ? CloudCheck : Cloud
  const label = sync.error
    ? 'Sync needs attention'
    : busy
      ? 'Connecting…'
      : !connection
        ? 'Sync across devices'
        : waiting
          ? 'Waiting for edits'
          : last
            ? 'Synced at ' + when(last)
            : 'Ready to sync'
  return (
    <section className="sync-box" aria-label="Workspace sync">
      <div className="setting-row">
        <Icon size={21} />
        <span>
          {label}
          <small>{connection?.url ?? 'Use your own Daybloom server.'}</small>
        </span>
        <button className="subtle" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
          {expanded ? 'Collapse' : connection ? 'Manage' : 'Set up'}
        </button>
      </div>
      {sync.error && (
        <p className="error" role="alert">
          {sync.error}
          {connection && ' Local saves continue. Daybloom will retry.'}
        </p>
      )}
      {expanded && (
        <>
          {!connection ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (await sync.connect(url, token)) setToken('')
              }}
            >
              <small>
                Merge tasks, projects, daily goals and farm progress with the other computers on this
                server. Lighting, layout and radio stay on this device.
              </small>
              {android && (
                <>
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={() => void sync.connect('', '', true)}
                  >
                    Pair Mac & merge workspace
                  </button>
                  <small>
                    With Tailscale connected, choose the private Daybloom pairing file from your Mac to
                    enable sync and Pip. For sync alone, enter a server below.
                  </small>
                </>
              )}
              <label>
                Server URL
                <input
                  type="url"
                  required
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="https://sync.example.com"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </label>
              <label>
                Access token
                <input
                  type="password"
                  required
                  autoComplete="off"
                  placeholder="Server token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy || !url.trim() || !token.trim()}>
                {busy ? 'Checking server…' : 'Connect & merge'}
              </button>
            </form>
          ) : (
            <>
              <small>
                Changes sync automatically. Disconnecting keeps this workspace on this device.
              </small>
              <div className="row">
                <button className="primary" disabled={busy} onClick={sync.now}>
                  <RefreshCw size={14} />
                  {busy ? 'Syncing…' : 'Sync now'}
                </button>
                <button className="subtle" disabled={busy} onClick={sync.disconnect}>
                  Disconnect
                </button>
              </div>
            </>
          )}
          {sync.conflictAt && (
            <small>
              Daybloom resolved overlapping edits on {new Date(sync.conflictAt).toLocaleString()}. A copy
              from before the merge is saved in the recovery folder.
            </small>
          )}
          <button
            className="sync-recovery"
            onClick={() => {
              void invoke('sync_backups').catch((e) => report(String(e)))
            }}
          >
            <FolderOpen size={14} />
            {android ? 'Export recovery copy' : 'Open recovery folder'}
          </button>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  )
}
