export type Station = { name: string; url: string }

export const presets: Station[] = [
  { name: 'Stream Africa', url: 'https://play.streamafrica.net/lofiradio' },
  { name: 'FluxFM Chillhop', url: 'https://streams.fluxfm.de/Chillhop/mp3-128/streams.fluxfm.de/' },
  { name: 'Lofi · laut.fm', url: 'https://stream.laut.fm/lofi' },
  { name: 'I Love Chillhop', url: 'https://streams.ilovemusic.de/iloveradio17.mp3' },
]
export const defaultStation = 1

// Many live streams have no file extension. Let the audio player negotiate
// formats instead of probing URLs or requiring a particular suffix.
export function streamUrl(input: string) {
  const raw = input.trim()
  if (!/^https?:\/\/[^/]/i.test(raw) || /[\s\\]/.test(raw)) return null
  try {
    const url = new URL(raw)
    if (!url.hostname || url.username || url.password) return null
    return url
  } catch {
    return null
  }
}
