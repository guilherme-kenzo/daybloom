import { useEffect, useState, useRef } from 'react'
import { ArrowDownToLine, Check, LoaderCircle, RefreshCw } from 'lucide-react'
import { version } from '../package.json'
import { android, invoke } from './bridge'
import { desktop, flushWrites } from './storage'
import './updates.css'

type Release = { version: string; notes: string }
type Phase =
  'idle' | 'checking' | 'current' | 'ready' | 'installing' | 'permission' | 'installer' | 'restart'
const pref = 'daybloom.auto-update-checks'
export function useUpdates() {
  const [automatic, enable] = useState(() => localStorage.getItem(pref) !== 'off')
  const [next, setNext] = useState<Release | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, warn] = useState('')
  const busy = useRef(false)
  const checked = useRef(0)
  async function check() {
    if (busy.current || phase === 'restart') return
    busy.current = true
    setPhase('checking')
    warn('')
    try {
      const release = await invoke<Release | null>('update_check')
      setNext(release)
      setPhase(release ? 'ready' : 'current')
      checked.current = Date.now()
    } catch {
      checked.current = Date.now() - 23 * 3600000
      setPhase(next ? 'ready' : 'idle')
      warn('Couldn’t reach GitHub Releases. Check your connection and try again.')
    } finally {
      busy.current = false
    }
  }
  useEffect(() => {
    if (!desktop || !automatic || next) return
    const wake = () => {
      if (!document.hidden && Date.now() - checked.current >= 86400000) void check()
    }
    const init = setTimeout(wake, 2500)
    const timer = setInterval(wake, 3600000)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('focus', wake)
    return () => {
      clearTimeout(init)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('focus', wake)
    }
  }, [automatic, next])
  async function install() {
    if (!next || busy.current) return
    busy.current = true
    warn('')
    try {
      await flushWrites()
      if (phase === 'restart') {
        await invoke('update_restart')
        return
      }
      setPhase('installing')
      const result = await invoke<'permission' | 'installer' | 'restart'>('update_install', {
        version: next.version,
      })
      setPhase(result)
    } catch (e) {
      setPhase(phase === 'restart' ? 'restart' : 'ready')
      warn(
        typeof e === 'string' && e.length < 155 && !e.includes('://')
          ? e
          : 'Couldn’t finish updating. Check your connection, storage and permissions.',
      )
    } finally {
      busy.current = false
    }
  }
  return {
    next,
    phase,
    check,
    install,
    error,
    automatic,
    toggle: (on: boolean) => {
      localStorage.setItem(pref, on ? 'on' : 'off')
      enable(on)
    },
  }
}

export function UpdateSettings({
  state,
  blocked,
}: {
  state: ReturnType<typeof useUpdates>
  blocked: boolean
}) {
  const { next, phase, error, check, install, automatic, toggle } = state
  const busy = phase === 'checking' || phase === 'installing'
  const restart = phase === 'restart'
  const upToDate = phase === 'current'
  return (
    <section className="updates" aria-label="App updates">
      <div className="update-state">
        {busy ? <LoaderCircle className="spinner" /> : upToDate ? <Check /> : <ArrowDownToLine />}
        <div aria-live="polite">
          <strong>
            {restart
              ? 'Ready to restart'
              : next
                ? 'Daybloom ' + next.version + ' available'
                : upToDate
                  ? 'You’re up to date'
                  : 'App updates'}
          </strong>
          <small>
            Daybloom {version} · {android ? 'Android' : 'macOS'}
          </small>
        </div>
        {!restart && (
          <button
            type="button"
            className={next ? 'icon' : 'subtle'}
            aria-label="Check for updates"
            onClick={check}
            disabled={busy}
          >
            <RefreshCw size={15} />
            {!next && (phase === 'checking' ? 'Checking…' : 'Check')}
          </button>
        )}
      </div>
      {next && (
        <>
          {!restart && next.notes && <p className="release-notes">{next.notes}</p>}
          {android && (
            <small>
              {phase === 'permission'
                ? 'Allow installs from Daybloom in Android settings, then return here and tap Continue.'
                : phase === 'installer'
                  ? 'Confirm in the Android installer. If you cancelled, you can reopen it.'
                  : 'Android will ask you to allow this installation.'}
            </small>
          )}
          {blocked && <p className="hint">Waiting for your workspace to finish saving.</p>}
          <button className="primary" disabled={busy || blocked} onClick={install}>
            {restart
              ? 'Restart Daybloom'
              : phase === 'installing'
                ? 'Downloading and verifying…'
                : phase === 'permission'
                  ? 'Continue'
                  : phase === 'installer'
                    ? 'Reopen installer'
                    : 'Download and install'}
          </button>
        </>
      )}
      {error && (
        <p className="hint" role="alert">
          {error}
        </p>
      )}
      <label>
        <span>Check automatically</span>
        <input type="checkbox" checked={automatic} onChange={(e) => toggle(e.target.checked)} />
      </label>
    </section>
  )
}
