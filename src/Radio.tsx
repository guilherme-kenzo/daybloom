import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  LoaderCircle,
  Pause,
  Play,
  Radio as RadioIcon,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { Data } from './model'
const stations = [
  { name: 'Stream Africa', url: 'https://play.streamafrica.net/lofiradio' },
  { name: 'FluxFM Chillhop', url: 'https://streams.fluxfm.de/Chillhop/mp3-128/streams.fluxfm.de/' },
  { name: 'Lofi · laut.fm', url: 'https://stream.laut.fm/lofi' },
  { name: 'I Love Chillhop', url: 'https://streams.ilovemusic.de/iloveradio17.mp3' },
]
export function Radio({ data, patch }: { data: Data; patch: (delta: Partial<Data>) => void }) {
  const { station, volume } = data
  const audio = useRef<HTMLAudioElement>(null)
  const [menu, setMenu] = useState(false)
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'failed'>('idle')
  const [mute, setMute] = useState(false)
  const active = status === 'loading' || status === 'playing'
  const current = useRef(0)
  function stop() {
    current.current++
    const player = audio.current!
    player.pause()
    player.removeAttribute('src')
    player.load()
    setStatus('idle')
  }
  function play(index: number) {
    const player = audio.current!
    const id = ++current.current
    player.src = stations[index].url
    setStatus('loading')
    player.play().catch(() => {
      if (id === current.current) setStatus('failed')
    })
  }
  function select(i: number) {
    const index = (i + stations.length) % stations.length
    setMenu(false)
    patch({ station: index })
    if (active) play(index)
    else setStatus('idle')
  }
  useEffect(() => {
    audio.current!.volume = volume
  }, [volume])
  useEffect(() => {
    if (status !== 'loading') return
    const timeout = setTimeout(() => {
      stop()
      setStatus('failed')
    }, 20000)
    return () => clearTimeout(timeout)
  }, [status, station])
  return (
    <div
      className={'radio ' + status}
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
      <div className="radio-label">
        <RadioIcon size={16} />
        {status === 'failed'
          ? 'Try another station'
          : status === 'loading'
            ? 'Tuning in…'
            : 'Lo-fi radio'}
        {status === 'playing' && <i />}
      </div>
      <button className="station" onClick={() => setMenu(!menu)} aria-expanded={menu}>
        {stations[station].name}
        <ChevronDown size={14} />
      </button>
      {menu && (
        <div className="popover station-list">
          {stations.map((s, i) => (
            <button key={s.name} onMouseDown={(e) => e.preventDefault()} onClick={() => select(i)}>
              {s.name}
              {station === i && <Check size={14} />}
            </button>
          ))}
        </div>
      )}
      <div className="transport">
        <button aria-label="Previous station" onClick={() => select(station - 1)}>
          <SkipBack size={15} fill="currentColor" />
        </button>
        <button
          className="play"
          aria-label={active ? 'Pause radio' : 'Play radio'}
          title={stations[station].name}
          onClick={() => (active ? stop() : play(station))}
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
