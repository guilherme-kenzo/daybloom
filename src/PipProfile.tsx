import { android, invoke } from './bridge'
import { BookOpen, CalendarDays, Mail, MessageCircle, Plug, Terminal } from 'lucide-react'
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
  useEffect(() => {
    if (!desktop) return
    let active = true
    setBusy(true)
    invoke<Settings>('pip_profile')
      .then((value) => {
        if (!active) return
        setSettings(value)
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
  if (android && !access.profile && access.error.startsWith('Pair your Mac'))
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
          ? 'Your phone profile is stored separately on your Mac.'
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
          ? 'Read files on your paired Mac in the Codex sandbox. Enable access on the Mac first.'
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

export function PhonePip({ onPair }: { onPair?: () => void }) {
  const [paired, set] = useState(false)
  const [error, report] = useState('')
  const [busy, wait] = useState(false)
  useEffect(() => {
    void invoke<boolean>('pip_pairing')
      .then(set)
      .catch((e) => report(String(e)))
  }, [])
  async function change() {
    report('')
    wait(true)
    try {
      if (paired) {
        await invoke('pip_disconnect')
        set(false)
      } else if (await invoke('pair_pip')) {
        set(true)
        onPair?.()
      }
    } catch (e) {
      report(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <section className="phone-pip">
      <div className="setting-row">
        <Plug size={20} />
        <span>
          {onPair ? 'Connect Pip' : 'Pip'}
          <small>
            {paired
              ? 'Paired over Tailscale. Your Mac runs Codex.'
              : 'Choose phone.daybloom with Tailscale connected. Only chat needs your Mac.'}
          </small>
        </span>
        <button className="subtle" disabled={busy} onClick={change}>
          {busy ? 'Connecting…' : paired ? 'Unpair' : 'Pair Mac'}
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {paired && !onPair && <PipSettings />}
    </section>
  )
}
