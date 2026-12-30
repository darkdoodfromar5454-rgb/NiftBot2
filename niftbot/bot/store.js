// All state in one JSON file. Secrets never go in here: they stay in environment variables.
// shortcut: one process and one file; move to a database only if several machines must share the queue.
import fs from 'node:fs'
import path from 'node:path'

export const DATA = path.resolve(process.env.DATA_DIR || path.join(import.meta.dirname, 'data'))
export const OUT = path.join(DATA, 'out')
fs.mkdirSync(OUT, { recursive: true })
const FILE = path.join(DATA, 'state.json')

const defaults = { paused: false, channels: [], jobs: [], guilds: {}, videos: [], series: {} }
const loaded = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}
export const db = {
  ...defaults,
  ...loaded,
  channels: Array.isArray(loaded.channels) ? loaded.channels : [],
  jobs: Array.isArray(loaded.jobs) ? loaded.jobs : [],
  guilds: loaded.guilds && typeof loaded.guilds === 'object' ? loaded.guilds : {},
  videos: Array.isArray(loaded.videos) ? loaded.videos : [],
  series: loaded.series && typeof loaded.series === 'object' ? loaded.series : {},
}

export function save() {
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(db, null, 1))
  fs.renameSync(FILE + '.tmp', FILE)
}

export function guildState(guildId) {
  db.guilds[guildId] ||= {
    guildId,
    onboarded: false,
    step: 'idle',
    pending: null,
    chatChannelId: null,
    mainChannelId: null,
    updatedAt: Date.now(),
  }
  return db.guilds[guildId]
}

export function recordVideo(entry) {
  const existing = db.videos.find(v => entry.videoId && v.videoId === entry.videoId && v.channelId === entry.channelId)
  if (existing) {
    Object.assign(existing, entry, { updatedAt: Date.now() })
    save()
    return existing
  }
  const v = {
    id: entry.id || entry.videoId || String(Date.now()),
    views: 0,
    likes: 0,
    comments: 0,
    uploadedAt: Date.now(),
    ...entry,
  }
  db.videos.push(v)
  if (db.videos.length > 500) db.videos = db.videos.slice(-500)
  save()
  return v
}
