// When automatic channels make their next video.
export const TZ = process.env.TZ_NAME || 'Africa/Cairo'
export const local = now => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour }
}
// The window is split evenly over the daily count, plus a random 20 to 60 minutes.
export function nextRun(c, now, random = Math.random) {
  const [a, b] = c.window
  return now + ((b - a) * 36e5) / c.perDay + (20 + random() * 40) * 6e4
}
export function due(c, jobs, now) {
  if (c.mode !== 'auto' || now < (c.next || 0)) return false
  const { day, hour } = local(now)
  if (hour < c.window[0] || hour >= c.window[1]) return false
  const today = jobs.filter(j => j.auto && j.channels.includes(c.id) && local(j.created).day === day)
  // one unfinished video at a time, so unanswered approvals do not pile up
  if (jobs.some(j => j.channels.includes(c.id) && ['queued', 'writing', 'rendering', 'approval'].includes(j.status))) return false
  return today.length < c.perDay
}
// The next time the clock shows this hour, at least 20 minutes from now. Used for scheduled publishing.
export function nextAt(hour, now = Date.now()) {
  let t = Math.ceil((now + 12e5) / 36e5) * 36e5
  for (let i = 0; i < 48 && local(t).hour !== hour; i++) t += 36e5
  return new Date(t).toISOString()
}
