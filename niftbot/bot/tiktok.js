// Sends a video to the TikTok inbox of the account as a draft; the person finishes the post in the app.
// Channel slot N starts from TT_REFRESH_TOKEN_N. TikTok replaces refresh tokens, so the newest one is kept in data/.
import fs from 'node:fs'
import path from 'node:path'
import { DATA } from './store.js'

const API = 'https://open.tiktokapis.com/v2'
const FILE = path.join(DATA, 'tiktok-tokens.json')
const kept = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {})
export const token = c => (c.platform === 'tiktok' && process.env.TT_CLIENT_KEY ? process.env[`TT_REFRESH_TOKEN_${c.slot}`] : null)

export function chunks(size, big = 64e6, part = 10e6) {
  const n = size <= big ? 1 : Math.floor(size / part)
  const each = size <= big ? size : part
  return Array.from({ length: n }, (_, i) => [i * each, i === n - 1 ? size - 1 : (i + 1) * each - 1])
}

async function access(c) {
  const all = kept()
  const env = token(c)
  if (!env) throw Error(`TikTok slot ${c.slot} is not connected (set TT_REFRESH_TOKEN_${c.slot}).`)
  // a new token in the environment wins over the one we kept
  const refresh = all[c.slot]?.from === env ? all[c.slot].refresh : env
  const t = await fetch(`${API}/oauth/token/`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_key: process.env.TT_CLIENT_KEY, client_secret: process.env.TT_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: refresh }),
  }).then(r => r.json())
  if (!t.access_token) throw Error(`TikTok sign-in failed: ${t.error_description || t.error}`)
  all[c.slot] = { from: env, refresh: t.refresh_token || refresh }
  fs.writeFileSync(FILE, JSON.stringify(all), { mode: 0o600 })
  return t.access_token
}

export async function upload(c, file) {
  const auth = await access(c)
  const data = fs.readFileSync(file)
  const parts = chunks(data.length)
  const start = await fetch(`${API}/post/publish/inbox/video/init/`, {
    method: 'POST',
    headers: { authorization: `Bearer ${auth}`, 'content-type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({ source_info: { source: 'FILE_UPLOAD', video_size: data.length, chunk_size: parts[0][1] + 1, total_chunk_count: parts.length } }),
  }).then(r => r.json())
  if (!start.data?.upload_url) throw Error(`TikTok: ${start.error?.message || start.error?.code}`)
  for (const [a, b] of parts) {
    const r = await fetch(start.data.upload_url, { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-range': `bytes ${a}-${b}/${data.length}` }, body: data.subarray(a, b + 1) })
    if (!r.ok) throw Error(`TikTok upload ${r.status}`)
  }
  return { url: 'sent to your TikTok inbox as a draft', videoId: start.data?.publish_id || null }
}

export async function getChannelInfo(c) {
  const auth = await access(c)
  const r = await fetch(`${API}/user/info/?fields=open_id,display_name,avatar_url,follower_count,likes_count,video_count`, {
    headers: { authorization: `Bearer ${auth}` },
  }).then(x => x.json())
  const u = r.data?.user
  if (!u) throw Error(`TikTok profile error: ${r.error?.message || 'missing user data'}`)
  return {
    externalId: u.open_id,
    name: u.display_name || c.name,
    handle: u.display_name || '',
    avatar: u.avatar_url || '',
    subscribers: Number(u.follower_count || 0),
    views: Number(u.likes_count || 0),
    videoCount: Number(u.video_count || 0),
  }
}

export async function listVideos(c, maxCount = 15) {
  const auth = await access(c)
  const r = await fetch(`${API}/video/list/?fields=id,title,video_description,share_url,view_count,like_count,comment_count,create_time`, {
    method: 'POST',
    headers: { authorization: `Bearer ${auth}`, 'content-type': 'application/json' },
    body: JSON.stringify({ max_count: Math.min(20, maxCount) }),
  }).then(x => x.json())
  return (r.data?.videos || []).map(v => ({
    videoId: v.id,
    title: v.title || 'TikTok Video',
    description: v.video_description || '',
    url: v.share_url || '',
    privacy: 'public',
    views: Number(v.view_count || 0),
    likes: Number(v.like_count || 0),
    comments: Number(v.comment_count || 0),
    uploadedAt: (v.create_time || 0) * 1000 || Date.now(),
  }))
}

export async function updateVideo() {
  throw Error('TikTok API does not support editing published video metadata. Edit it in the TikTok app.')
}

export async function deleteVideo() {
  throw Error('TikTok API does not support deleting published videos. Delete it in the TikTok app.')
}
