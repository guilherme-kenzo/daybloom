import { useEffect, useRef, useState } from 'react'
import { Mic, Square, X } from 'lucide-react'
import { android, invoke } from './bridge'
const pref = 'daybloom.voice-language'
const languages = Array.from(new Set(['pt-BR', 'en-US', navigator.language]))
export function useDictation(append: (text: string) => void) {
  const [locale, language] = useState(() => localStorage.getItem(pref) || 'pt-BR')
  const [listening, set] = useState(false)
  const [options, show] = useState(false)
  const [error, warn] = useState('')
  const active = useRef(false)
  function cancel() {
    if (active.current) void invoke('dictate_stop', { cancel: true }).catch(() => {})
    active.current = false
    set(false)
    show(false)
  }
  useEffect(() => {
    const hidden = () => {
      if (!android && document.hidden && active.current) cancel()
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      if (active.current) void invoke('dictate_stop', { cancel: true }).catch(() => {})
      active.current = false
    }
  }, [])
  async function start() {
    if (active.current) return
    active.current = true
    warn('')
    set(true)
    localStorage.setItem(pref, locale)
    try {
      const text = await invoke<string>('dictate', { locale })
      if (active.current && text?.trim()) append(text.trim())
      show(false)
    } catch (e) {
      if (active.current) warn(String(e))
    } finally {
      set(false)
      active.current = false
    }
  }
  return {
    listening,
    button: (
      <button
        type="button"
        title="Dictate a message"
        aria-label="Dictate a message"
        aria-expanded={options}
        className="voice-mic"
        onClick={() => (options ? cancel() : show(true))}
      >
        <Mic size={18} />
      </button>
    ),
    controls: options && (
      <div className="dictation">
        <div>
          {listening ? (
            <>
              <span role="status">Dictating…</span>
              <button type="button" onClick={() => void invoke('dictate_stop', { cancel: false })}>
                <Square size={14} />
                Finish
              </button>
            </>
          ) : (
            <>
              {languages.map((tag) => (
                <button
                  type="button"
                  key={tag}
                  aria-pressed={locale === tag}
                  onClick={() => language(tag)}
                >
                  {tag}
                </button>
              ))}
              <button type="button" className="voice-start" onClick={start}>
                <Mic size={15} /> Start
              </button>
            </>
          )}
          <button type="button" aria-label="Cancel dictation" onClick={cancel}>
            <X size={17} />
          </button>
        </div>
        {error ? (
          <small role="alert">{error}</small>
        ) : (
          <small>
            Review before sending. {android ? 'Your speech provider' : 'Apple'} may process audio online.
          </small>
        )}
      </div>
    ),
  }
}
