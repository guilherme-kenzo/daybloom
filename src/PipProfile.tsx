import { android, invoke } from './bridge'
import {
  BookOpen,
  CalendarDays,
  Mail,
  MessageCircle,
  Plug,
  Terminal,
  Server,
  QrCode,
  FileKey,
  RefreshCw,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { desktop } from './storage'

const sources = [
  ['obsidian', 'Obsidian', BookOpen, 'obsidian'],
  ['telegram', 'Telegram', MessageCircle, 'telegram-fedora'],
  ['email', 'Email', Mail, 'email-fedora'],
  ['calendar', 'Google Calendar', CalendarDays, 'Google Calendar'],
] as const
type Source = (typeof sources)[number][0]
type Profile = Record<Source | 'enabled' | 'shell', boolean>
type Settings = { limits?: Profile; profile: Profile; available: Source[]; warning?: string | null }

export function usePipProfile() {
  const [settings, setSettings] = useState<Settings>()
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [revision, reload] = useState(0)
  const [checkedAt, checked] = useState('')
  useEffect(() => {
    if (!desktop) return
    let active = true
    setBusy(true)
    invoke<Settings>('pip_profile')
      .then((value) => {
        if (!active) return
        setSettings(value)
        if (revision > 0) checked(new Date().toLocaleTimeString())
        setError('')
      })
      .catch((e) => active && setError(String(e)))
      .finally(() => active && setBusy(false))
    return () => {
      active = false
    }
  }, [revision])
  const profile = settings?.profile
  const available = settings?.available ?? []
  const save = async (next: Profile) => {
    if (busy) return
    setBusy(true)
    if (settings) setSettings({ ...settings, profile: next })
    try {
      setSettings(await invoke<Settings>('save_pip_profile', { profile: next }))
      setError('')
    } catch (e) {
      setSettings(settings)
      setError('Couldn’t save Pip’s profile. ' + String(e))
    } finally {
      setBusy(false)
    }
  }
  const toggle = (key: keyof Profile) => profile && void save({ ...profile, [key]: !profile[key] })
  const count = available.filter((id) => profile?.[id]).length
  return {
    profile,
    checkedAt,
    available,
    limits: settings?.limits,
    busy,
    toggle,
    label: !profile ? 'Pip profile' : profile.enabled ? 'MCP on · ' + count : 'MCP off',
    error: error || (profile?.enabled && settings?.warning) || '',
    retry: () => reload((n) => n + 1),
    reset: () =>
      void save({
        enabled: false,
        obsidian: false,
        telegram: false,
        email: false,
        calendar: false,
        shell: false,
      }),
  }
}

type Access = ReturnType<typeof usePipProfile>

export function ProfileError({ access }: { access: Access }) {
  if (!access.error) return null
  if (android && !access.profile && access.error.startsWith('Connect Pip'))
    return <PhonePip onPair={access.retry} />
  return (
    <div role="alert" className="profile-error error">
      {access.error}
      <div className="row">
        <button className="subtle" disabled={access.busy} onClick={access.retry}>
          Reload profile
        </button>
        {!android && !access.profile && (
          <button className="subtle" disabled={access.busy} onClick={access.reset}>
            Reset with tools off
          </button>
        )}
      </div>
    </div>
  )
}

export function ProfileOptions({ access }: { access: Access }) {
  const { profile, busy, toggle, available } = access
  if (!profile) return null
  return (
    <section className="pip-options" aria-label="Pip profile">
      <label>
        <Plug size={17} />
        <strong>MCP integrations</strong>
        <input
          type="checkbox"
          checked={profile.enabled}
          disabled={busy || access.limits?.enabled === false}
          onChange={() => toggle('enabled')}
        />
      </label>
      <p>
        Pip can search and read these sources when you ask.{' '}
        {android
          ? 'Your phone profile is stored separately on your Pip server.'
          : 'Your choices stay on this device.'}
      </p>
      <div className="pip-sources">
        {sources.map(([id, name, Icon, server]) => {
          const configured = available.includes(id) && access.limits?.[id] !== false
          return (
            <label key={id} className={profile.enabled && configured ? '' : 'inactive'}>
              <Icon size={16} />
              <span>
                {name}
                {!configured && (
                  <small>
                    {id === 'calendar' ? 'Disabled in Codex' : 'Enable ' + server + ' in Codex'}
                  </small>
                )}
              </span>
              <input
                type="checkbox"
                aria-label={name}
                checked={profile[id] && configured}
                disabled={busy || !profile.enabled || !configured}
                onChange={() => toggle(id)}
              />
            </label>
          )
        })}
      </div>
      <label>
        <Terminal size={17} />
        <strong>Read-only shell</strong>
        <input
          type="checkbox"
          checked={profile.shell}
          disabled={busy || access.limits?.shell === false}
          onChange={() => toggle('shell')}
        />
      </label>
      <p>
        {android
          ? 'Read files in the server’s Codex sandbox. The server controls access.'
          : 'Allow local commands to read files in the Codex sandbox, independently of MCP.'}
      </p>
    </section>
  )
}

export function PipSettings() {
  const access = usePipProfile()
  const [expanded, setExpanded] = useState(false)
  return (
    <section aria-label="Pip integrations">
      <div className="setting-row pip-summary">
        <Plug size={20} />
        <span>
          Pip profile
          <small>
            {access.label}
            {access.profile?.shell ? ' · Shell on' : ''}
          </small>
        </span>
        <button className="subtle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Done' : 'Customize'}
        </button>
      </div>
      {expanded && <ProfileOptions access={access} />}
      <ProfileError access={access} />
    </section>
  )
}

type Host = { url: string; host?: string; device?: string }

function HostStatus({
  server,
  manage,
  busy,
  open,
}: {
  server: Host
  manage: () => void
  busy: boolean
  open: boolean
}) {
  const access = usePipProfile()
  const [expanded, expand] = useState(false)
  const status = access.busy ? 'Checking…' : access.error ? 'Check connection' : 'Connected'
  return (
    <>
      <div className="setting-row">
        <Server size={19} />
        <span>
          Pip · {server.host || 'Private server'}
          <small className={status === 'Connected' ? 'pip-online' : ''} aria-live="polite">
            {status} · {server.url.replace('https://', '')}
          </small>
        </span>
        <button className="subtle" disabled={busy} onClick={manage} aria-expanded={open}>
          {open ? 'Close' : 'Manage'}
        </button>
      </div>
      <div className="pip-actions">
        <button className="subtle" disabled={busy || access.busy} onClick={access.retry}>
          <RefreshCw size={15} /> Test connection
        </button>
        <button
          className="subtle"
          disabled={busy || !access.profile || !!access.error}
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          <Plug size={15} /> {expanded ? 'Done' : access.label}
        </button>
      </div>
      {access.checkedAt && !access.busy && !access.error && (
        <small role="status" className="pip-online">
          Server verified at {access.checkedAt}
        </small>
      )}
      {access.error && (
        <p className="error" role="alert">
          {access.error}
        </p>
      )}
      {expanded && !access.error && <ProfileOptions access={access} />}
      {open && server.device && <small>Device ID · {server.device}</small>}
    </>
  )
}

export function PhonePip({ onPair }: { onPair?: () => void }) {
  const [server, set] = useState<Host | null>(null)
  const [error, report] = useState('')
  const [busy, wait] = useState(true)
  const [expanded, expand] = useState(!!onPair)
  const [confirm, ask] = useState(false)
  const [revision, refresh] = useState(0)
  useEffect(() => {
    let active = true
    invoke<Host | null>('pip_server')
      .then((info) => {
        if (active) set(info)
      })
      .catch((e) => {
        if (active) report(String(e))
      })
      .finally(() => {
        if (active) wait(false)
      })
    return () => {
      active = false
    }
  }, [])
  async function change(method: 'scan_pip' | 'pair_pip' | 'pip_disconnect') {
    if (busy) return
    report('')
    wait(true)
    try {
      if (method === 'pip_disconnect') {
        await invoke(method)
        set(null)
        expand(false)
      } else {
        const next = await invoke<Host | null>(method)
        if (!next) return
        set(next)
        refresh((n) => n + 1)
        expand(false)
        onPair?.()
      }
    } catch (e) {
      report(String(e))
    } finally {
      wait(false)
      ask(false)
    }
  }
  function toggle() {
    ask(false)
    report('')
    expand(!expanded)
  }
  return (
    <section className="phone-pip" aria-label="Pip server">
      {server && !onPair ? (
        <HostStatus key={revision} server={server} busy={busy} manage={toggle} open={expanded} />
      ) : (
        <div className="setting-row">
          <Plug size={20} />
          <span>
            {onPair ? 'Connect Pip' : 'Pip'}
            <small>
              {busy
                ? 'Connecting…'
                : expanded
                  ? 'Scan a code from your Pip server.'
                  : 'Chat through your own Codex server.'}
            </small>
          </span>
          {!onPair && (
            <button className="subtle" aria-expanded={expanded} disabled={busy} onClick={toggle}>
              {expanded ? 'Close' : 'Connect Pip'}
            </button>
          )}
        </div>
      )}
      {expanded && (
        <div className="pip-setup">
          <small>
            {server
              ? 'Your current server stays connected until the new one is verified. '
              : 'Relay codes work without a VPN on this phone. Each code lasts five minutes. '}
            Task sync stays separate.
          </small>
          <div className="pip-actions">
            <button type="button" className="primary" disabled={busy} onClick={() => change('scan_pip')}>
              <QrCode size={17} /> Scan QR
            </button>
            <button type="button" className="subtle" disabled={busy} onClick={() => change('pair_pip')}>
              <FileKey size={16} /> Choose file
            </button>
          </div>
          {server && (
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => (confirm ? change('pip_disconnect') : ask(true))}
            >
              {confirm ? 'Confirm disconnect' : 'Disconnect Pip'}
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  )
}
