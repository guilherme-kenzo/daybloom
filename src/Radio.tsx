import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  LoaderCircle,
  Pause,
  Pencil,
  Plus,
  Trash2,
  Play,
  Radio as RadioIcon,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { Data } from './model'
import { defaultStation, presets, streamUrl, type Station } from './stations'
import { android, invoke } from './bridge'
import { Modal } from './Dialogs'

function StationEditor({
  stations,
  index,
  close,
  save,
  remove,
}: {
  stations: Station[]
  index: number
  close: () => void
  save: (station: Station) => void
  remove: () => void
}) {
  const original = stations[index]
  const [input, setInput] = useState(original?.url ?? '')
  const [name, setName] = useState(original?.name ?? '')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const url = streamUrl(input)
  const nameHint = url?.hostname.replace(/^www\./, '') || 'Station name'
  return (
    <Modal title={original ? 'Edit station' : 'Add station'} close={close} kind="station-dialog">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (!url)
            return setError(
              'Enter a complete http:// or https:// stream URL without a username or password.',
            )
          const duplicate = stations.find((s, i) => i !== index && streamUrl(s.url)?.href === url.href)
          if (duplicate) return setError('This stream is already saved as “' + duplicate.name + '”.')
          save({ name: name.trim() || nameHint, url: url.href })
        }}
      >
        <label htmlFor="stream-url">Stream URL</label>
        <input
          id="stream-url"
          type="url"
          autoComplete="off"
          spellCheck={false}
          required
          placeholder="https://radio.example.com/live"
          value={input}
          aria-describedby="stream-hint"
          aria-invalid={!!error}
          onChange={(e) => {
            setInput(e.target.value)
            setError('')
            setConfirm(false)
          }}
        />
        <p className={error ? 'error' : 'hint'} id="stream-hint" role={error ? 'alert' : undefined}>
          {error || 'Paste the direct audio stream link. A station’s homepage won’t play.'}
        </p>
        <label htmlFor="station-name">
          Station name <span>Optional</span>
        </label>
        <input
          id="station-name"
          value={name}
          maxLength={80}
          placeholder={nameHint}
          onChange={(e) => {
            setName(e.target.value)
            setConfirm(false)
          }}
        />
        <div className="actions">
          {original && (
            <button
              type="button"
              className="text-button danger"
              onClick={() => (confirm ? remove() : setConfirm(true))}
            >
              <Trash2 size={15} />
              {confirm ? 'Confirm removal' : 'Remove'}
            </button>
          )}
          <button type="button" className="subtle" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!input.trim()}>
            {original ? 'Save changes' : 'Add station'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
export function Radio({ data, patch }: { data: Data; patch: (delta: Partial<Data>) => void }) {
  const { station, volume, customStations } = data
  const stations = [...presets, ...customStations]
  const [editor, edit] = useState<number | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const [menu, setMenu] = useState(false)
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'failed'>('idle')
  const [mute, setMute] = useState(false)
  const active = status === 'loading' || status === 'playing'
  const current = useRef(0)
  function stop() {
    if (android) {
      void invoke('radio_pause').catch(() => setStatus('failed'))
      setStatus('idle')
      return
    }
    current.current++
    const player = audio.current!
    player.pause()
    player.removeAttribute('src')
    player.load()
    setStatus('idle')
  }
  function play(url: string, list = stations) {
    if (android) {
      setStatus('loading')
      void invoke('radio_play', {
        stations: list,
        station: list.findIndex((s) => s.url === url),
        volume: mute ? 0 : volume,
      }).catch(() => setStatus('failed'))
      return
    }
    const player = audio.current!
    const id = ++current.current
    player.src = url
    setStatus('loading')
    player.play().catch(() => {
      if (id === current.current) setStatus('failed')
    })
  }
  function select(i: number) {
    const index = (i + stations.length) % stations.length
    setMenu(false)
    patch({ station: index })
    if (active) play(stations[index].url)
    else stop()
    trigger.current?.focus()
  }
  function openEditor(index: number) {
    setMenu(false)
    trigger.current?.focus()
    edit(index)
  }
  function saveStation(value: Station) {
    if (editor === null) return
    const custom = [...customStations]
    custom[editor - presets.length] = value
    const selected = editor === stations.length ? editor : station
    if (selected === editor && stations[editor]?.url !== value.url) {
      if (active) play(value.url, [...presets, ...custom])
      else stop()
    }
    patch({ customStations: custom, station: selected })
    edit(null)
  }
  function removeStation() {
    if (editor === null) return
    if (editor === station) stop()
    patch({
      customStations: customStations.filter((_, i) => i + presets.length !== editor),
      station: editor === station ? defaultStation : station > editor ? station - 1 : station,
    })
    edit(null)
  }
  const state = useRef({ station, stations, patch })
  state.current = { station, stations, patch }
  useEffect(() => {
    if (!android) return
    const update = (e: Event) => {
      const { status, url } = (e as CustomEvent).detail
      setStatus(status)
      const { stations, station, patch } = state.current
      const index = stations.findIndex((s) => s.url === url)
      if (index !== -1 && index !== station) patch({ station: index })
    }
    window.addEventListener('daybloom:radio', update)
    void invoke('radio_state').catch(() => setStatus('failed'))
    return () => window.removeEventListener('daybloom:radio', update)
  }, [])
  // A backup restore can replace the station list during playback.
  const selectedUrl = stations[station].url
  useEffect(() => {
    const player = audio.current!
    if (player.hasAttribute('src') && player.src !== new URL(selectedUrl).href) stop()
  }, [selectedUrl])
  useEffect(() => {
    audio.current!.volume = volume
    if (android)
      void invoke('radio_volume', { volume: mute ? 0 : volume }).catch(() => setStatus('failed'))
  }, [volume, mute])
  useEffect(() => {
    if (status !== 'loading') return
    const timeout = setTimeout(() => {
      stop()
      setStatus('failed')
    }, 20000)
    return () => clearTimeout(timeout)
  }, [status, selectedUrl])
  return (
    <div
      className={'radio ' + status}
      onKeyDown={(e) => {
        if (editor !== null) e.stopPropagation()
        if (menu && e.key === 'Escape') {
          setMenu(false)
          trigger.current?.focus()
          e.preventDefault()
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false)
      }}
    >
      <audio
        ref={audio}
        muted={mute}
        preload="none"
        onPlaying={() => setStatus('playing')}
        onWaiting={() => {
          if (active) setStatus('loading')
        }}
        onError={() => {
          if (audio.current?.hasAttribute('src')) setStatus('failed')
        }}
        onEnded={() => setStatus('failed')}
      />
      <div className="radio-label" role="status">
        <RadioIcon size={16} />
        {status === 'failed'
          ? 'Stream unavailable'
          : status === 'loading'
            ? 'Tuning in…'
            : station >= presets.length
              ? 'Radio'
              : 'Lo-fi radio'}
        {status === 'playing' && <i />}
      </div>
      <button
        className="station"
        ref={trigger}
        title={stations[station].name}
        onClick={(e) => {
          e.currentTarget.focus()
          setMenu(!menu)
        }}
        aria-expanded={menu}
      >
        <span>{stations[station].name}</span>
        <ChevronDown size={14} />
      </button>
      {menu && (
        <div className="popover station-list">
          <div className="station-options">
            {stations.map((s, i) => (
              <div className="station-row" key={i} onMouseDown={(e) => e.preventDefault()}>
                <button
                  title={s.name}
                  onClick={() => select(i)}
                  aria-current={station === i ? 'true' : undefined}
                >
                  <span>{s.name}</span>
                  {station === i && <Check size={14} />}
                </button>
                {i >= presets.length && (
                  <button
                    className="edit-station"
                    aria-label={'Edit ' + s.name}
                    title="Edit station"
                    onClick={() => openEditor(i)}
                  >
                    <Pencil size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            className="add-station"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => openEditor(stations.length)}
          >
            <Plus size={15} />
            Add station
          </button>
        </div>
      )}
      {editor !== null && (
        <StationEditor
          stations={stations}
          index={editor}
          close={() => edit(null)}
          save={saveStation}
          remove={removeStation}
        />
      )}
      <div className="transport">
        <button aria-label="Previous station" onClick={() => select(station - 1)}>
          <SkipBack size={15} fill="currentColor" />
        </button>
        <button
          className="play"
          aria-label={active ? 'Pause radio' : 'Play radio'}
          title={stations[station].name}
          onClick={() => (active ? stop() : play(selectedUrl))}
        >
          {status === 'loading' ? (
            <LoaderCircle size={16} className="spin" />
          ) : active ? (
            <Pause size={14} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
        </button>
        <button aria-label="Next station" onClick={() => select(station + 1)}>
          <SkipForward size={15} fill="currentColor" />
        </button>
      </div>
      <div className="volume">
        <button aria-label={mute ? 'Unmute radio' : 'Mute radio'} onClick={() => setMute(!mute)}>
          {mute || volume === 0 ? (
            <VolumeX size={15} />
          ) : volume < 0.5 ? (
            <Volume1 size={15} />
          ) : (
            <Volume2 size={15} />
          )}
        </button>
        <input
          type="range"
          min="0"
          max="1"
          step=".01"
          aria-label="Radio volume"
          value={mute ? 0 : volume}
          onChange={(e) => {
            setMute(false)
            patch({ volume: +e.target.value })
          }}
          style={{
            background:
              'linear-gradient(to right, #e1d6ff ' + (mute ? 0 : volume * 100) + '%, #ffffff36 0%)',
          }}
        />
      </div>
    </div>
  )
}
