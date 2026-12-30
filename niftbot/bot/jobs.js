// The queue: one video at a time. write -> render -> (approval) -> publish -> analytics sync.
import path from 'node:path'
import crypto from 'node:crypto'
import { db, save, recordVideo, OUT } from './store.js'
import { write, generateMeta } from './story.js'
import { render } from './render.js'
import * as youtube from './youtube.js'
import * as tiktok from './tiktok.js'
import { due, nextRun } from './schedule.js'
import { STYLES } from './styles.js'
import { getActiveSeries, commitStoryToSeries, attachSeriesVideoUrl } from './series.js'
import { pickSmartStyle } from './optimizer.js'
import { planSfx } from './sfx.js'

export const platforms = { youtube, tiktok }
export const connected = c => !!platforms[c.platform].token(c)
export const tools = { write, render, upload: (c, ...x) => platforms[c.platform].upload(c, ...x) }
export let notify = async () => {}
export let onPublished = async () => {}
export let onProgressUpdate = async () => {}
export const onNotify = f => (notify = f)
export const onPublish = f => (onPublished = f)
export const onProgress = f => (onProgressUpdate = f)
export const job = id => db.jobs.find(j => j.id === id)
export const channel = id => db.channels.find(c => c.id === id)
const running = new Map()
let busy = false

export function expandChannels(ids = []) {
  const out = new Set()
  for (const id of ids) {
    const c = channel(id)
    if (!c) continue
    out.add(c.id)
    for (const linked of c.crossPostTo || []) {
      if (channel(linked)) out.add(linked)
    }
  }
  return [...out]
}

export function add({ channels, style, idea = '', roblox = '', auto = false, forcedParts = null, replyTo }) {
  const expanded = expandChannels(channels)
  const j = { id: crypto.randomUUID().slice(0, 8), channels: expanded.length ? expanded : channels, style, idea, roblox, auto, forcedParts, replyTo, status: 'queued', progress: 0, created: Date.now() }
  db.jobs.push(j)
  if (db.jobs.length > 200) db.jobs = db.jobs.filter((x, i) => i >= db.jobs.length - 200 || ['queued', 'approval'].includes(x.status))
  save()
  setImmediate(work)
  return j
}

export function cancel(id) {
  const j = job(id)
  if (!j || !['queued', 'writing', 'rendering', 'approval'].includes(j.status)) return false
  j.status = 'cancelled'
  save()
  running.get(id)?.abort()
  return true
}

export async function work() {
  if (busy) return
  busy = true
  try {
    let j
    while ((j = db.jobs.find(x => x.status === 'queued'))) await one(j)
  } finally {
    busy = false
  }
}

async function one(j) {
  const stop = new AbortController()
  running.set(j.id, stop)
  const alive = () => stop.signal.throwIfAborted()
  try {
    j.status = 'writing'
    save()
    onProgressUpdate(j, 10, 'Writing viral story & picking best hook...').catch(() => {})
    const c = channel(j.channels[0])
    if (!j.story) {
      const written = await tools.write(j.style, j.idea, c, { research: j.auto, roblox: j.roblox, forcedParts: j.forcedParts })
      Object.assign(j, written)
      j.uploadMeta = generateMeta(j.story, j.style, c)
      j.sfxCues = planSfx(j.story).length
      if (c?.id) {
        j.seriesState = commitStoryToSeries(c.id, written.meta || {}, {
          style: j.style,
          title: j.uploadMeta.title,
          jobId: j.id,
        })
      }
    }
    alive()
    j.status = 'rendering'
    save()
    onProgressUpdate(j, 20, 'Generating ElevenLabs voice & rendering video...').catch(() => {})
    j.file = path.join(OUT, `${j.id}.mp4`)
    const r = await tools.render(j.story, j.file, {
      signal: stop.signal,
      onProgress: p => {
        j.progress = p
        onProgressUpdate(j, Math.min(95, 20 + Math.round(p * 0.75)), `Rendering frames... ${p}%`).catch(() => {})
      },
      channel: c,
    })
    alive()
    j.seconds = r.seconds
    j.thumb = r.thumb
    if (r.noBgmFile) j.noBgmFile = r.noBgmFile
    onProgressUpdate(j, 100, 'Finished! Ready for approval / publishing.').catch(() => {})
    const ask = j.channels.some(id => channel(id)?.approval !== false)
    j.status = ask ? 'approval' : 'publishing'
    save()
    await notify(j)
    if (!ask) await publish(j)
  } catch (e) {
    if (j.status !== 'cancelled') {
      j.tries = (j.tries || 0) + 1
      j.status = j.tries < 2 ? 'queued' : 'failed'
      j.error = String(e.message).slice(0, 300)
      save()
      if (j.status === 'failed') await notify(j).catch(console.error)
      console.error(j.id, e.message)
    }
  } finally {
    running.delete(j.id)
  }
}

export async function publish(j) {
  j.status = 'publishing'
  j.results ||= {}
  save()
  for (const id of j.channels) {
    const c = channel(id)
    if (!c || j.results[id]?.ok) continue
    try {
      const meta = j.uploadMeta || generateMeta(j.story || '', j.style, c)
      const res = connected(c)
        ? await tools.upload(c, j.file, {
            title: j.title || meta.title,
            caption: (j.meta?.caption?.replaceAll('\\n', '\n') || meta.caption),
            tags: meta.tags,
          })
        : null
      const url = typeof res === 'string' ? res : res?.url || 'ready to post by hand'
      const videoId = typeof res === 'object' ? res?.videoId : null
      j.results[id] = { ok: true, text: url, videoId }
      recordVideo({
        videoId,
        channelId: c.id,
        platform: c.platform,
        title: j.title || meta.title,
        description: meta.caption,
        url,
        privacy: c.privacy || process.env.YT_PRIVACY || 'private',
        jobId: j.id,
        style: j.style,
      })
      if (url?.startsWith('http')) attachSeriesVideoUrl(c.id, j.id, url)
      // Auto-post CTA comment on YouTube Shorts (e.g. "Comment PART 2!")
      if (c.platform === 'youtube' && videoId && meta.pinnedComment && process.env.AUTO_COMMENT !== 'false') {
        youtube.postComment(c, videoId, meta.pinnedComment).catch(e => console.warn('Auto-comment skipped:', e.message))
      }
      // Keep secondary cross-posted channels' series memory in sync too
      if (id !== j.channels[0] && j.seriesState) {
        commitStoryToSeries(id, j.meta || {}, { style: j.style, title: j.title || meta.title, jobId: j.id })
        if (url?.startsWith('http')) attachSeriesVideoUrl(id, j.id, url)
      }
      onPublished(c, j).catch(console.error)
    } catch (e) {
      j.results[id] = { ok: false, text: e.message.slice(0, 200) }
    }
    save()
  }
  j.status = Object.values(j.results).every(r => r.ok) ? 'done' : 'failed'
  save()
  await notify(j)
}

export function tick(now = Date.now()) {
  if (db.paused) return
  for (const c of db.channels) {
    if (!due(c, db.jobs, now)) continue
    c.next = nextRun(c, now)
    // Auto-continue an active multi-part series before starting a fresh story!
    const activeSeries = getActiveSeries(c.id)
    const style = activeSeries?.style && STYLES[activeSeries.style] ? activeSeries.style : pickSmartStyle(c)
    add({ channels: [c.id], style, auto: true })
  }
  save()
}

export function recover() {
  for (const j of db.jobs) {
    if (['writing', 'rendering'].includes(j.status)) j.status = 'queued'
    if (j.status === 'publishing') Object.assign(j, { status: 'failed', error: 'Stopped during upload. Check the channel before making it again.' })
  }
  save()
}
