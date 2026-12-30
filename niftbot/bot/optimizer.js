// Data-driven Style Optimizer & Analytics Leaderboard.
// Learns which styles earn the most views/likes/comments per channel and weights auto-mode toward winners.
import { db } from './store.js'
import { STYLES } from './styles.js'

function scoreVideo(v) {
  const views = Number(v.views || 0)
  const likes = Number(v.likes || 0)
  const comments = Number(v.comments || 0)
  // Comments and likes signal strong retention/engagement for Shorts algorithms
  return views + likes * 8 + comments * 15
}

export function styleStatsForChannel(channelId) {
  const vids = db.videos.filter(v => v.channelId === channelId && v.style)
  const map = new Map()
  for (const v of vids) {
    const entry = map.get(v.style) || { style: v.style, count: 0, views: 0, likes: 0, comments: 0, score: 0 }
    entry.count++
    entry.views += Number(v.views || 0)
    entry.likes += Number(v.likes || 0)
    entry.comments += Number(v.comments || 0)
    entry.score += scoreVideo(v)
    map.set(v.style, entry)
  }
  return [...map.values()]
    .map(e => ({ ...e, avgScore: e.count ? Math.round(e.score / e.count) : 0 }))
    .sort((a, b) => b.avgScore - a.avgScore)
}

export function topStyleForChannel(channelId) {
  const stats = styleStatsForChannel(channelId)
  return stats[0] || null
}

// Weighted random style picker: favors proven winners while still exploring (25% exploration rate)
export function pickSmartStyle(c, random = Math.random) {
  const pool = c.styles?.length ? c.styles : Object.keys(STYLES)
  if (pool.length <= 1) return pool[0] || 'town'
  const stats = styleStatsForChannel(c.id).filter(s => pool.includes(s.style))
  if (!stats.length || random() < 0.25) {
    return pool[Math.floor(random() * pool.length)]
  }
  const weights = pool.map(k => {
    const s = stats.find(x => x.style === k)
    return 1 + (s ? Math.log10(Math.max(10, s.avgScore + 10)) * 2 : 0)
  })
  const total = weights.reduce((a, b) => a + b, 0)
  let r = random() * total
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i]
    if (r <= 0) return pool[i]
  }
  return pool[0]
}

export function formatLeaderboard() {
  const rows = db.channels.map(c => {
    const stats = c.stats || {}
    const top = topStyleForChannel(c.id)
    const vids = db.videos.filter(v => v.channelId === c.id)
    const totalViews = Number(stats.views || vids.reduce((a, v) => a + Number(v.views || 0), 0))
    const subs = Number(stats.subscribers || 0)
    return {
      name: c.name,
      platform: c.platform === 'youtube' ? 'YT' : 'TT',
      subs,
      views: totalViews,
      videos: Number(stats.videoCount || vids.length),
      topStyle: top ? `${STYLES[top.style]?.name || top.style} (${top.avgScore} pts)` : 'Gathering data',
    }
  }).sort((a, b) => b.views - a.views)

  if (!rows.length) return 'No channels yet. Add a YouTube or TikTok channel to start tracking analytics!'
  return rows.map((r, i) =>
    `**#${i + 1} ${r.name}** (${r.platform}) — ${r.views.toLocaleString()} views • ${r.subs.toLocaleString()} subs • ${r.videos} videos\n   Top style: *${r.topStyle}*`
  ).join('\n')
}
