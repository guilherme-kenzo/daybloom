import { type Farm } from './farm'
export const idleAfter = 5 * 60_000
export type Visit = { at: number; farm: number; headline: string; turn: number }
export type Chapter = { from: number; until: number; lines: string[] }
export const visit = (f: Farm, at: number): Visit => ({
  at,
  farm: f.started,
  headline: f.world.history[0] || '',
  turn: f.turn,
})

// Keep narrative milestones even when many repetitions crowd the activity log.
export function recap(last: Visit, f: Farm, now: number): Chapter | null {
  if (!last || f.started !== last.farm || now - last.at < idleAfter || last.turn > f.turn) return null
  const entries = f.log
    .filter((e) => e.at > last.at && e.at <= now && !/^(Finished|Started) “/.test(e.text))
    .reverse()
  const news: string[] = []
  for (const text of f.world.history) {
    if (text === last.headline) break
    news.push(text)
  }
  const events = new Map<string, number>()
  for (const { text } of entries) {
    if (news.some((n) => n.endsWith(text) || n.includes(' · ' + text + ' “'))) continue
    events.set(text, (events.get(text) || 0) + 1)
  }
  const moments = Array.from(events, ([line, n]) => (n > 1 ? line + ' ×' + n : line))
  const milestones = news.slice(0, 4).reverse()
  const available = 7 - milestones.length
  const highlights =
    moments.length <= available
      ? moments
      : Array.from(
          { length: available },
          (_, i) => moments[Math.round((i * (moments.length - 1)) / (available - 1))],
        )
  const lines = [...milestones, ...highlights]
  return lines.length ? { from: last.at, until: now, lines } : null
}
