// YouTube Data API v3 integration: upload, channel info, analytics, list, edit, delete.
// Channel slot N reads YT_REFRESH_TOKEN_N. Public lookups can use YT_API_KEY.
import fs from 'node:fs'
import { nextAt } from './schedule.js'

export const token = c => (c.platform === 'youtube' ? process.env[`YT_REFRESH_TOKEN_${c.slot}`] : null)

async function accessToken(c) {
  const refresh = token(c)
  if (!refresh) throw Error(`YouTube slot ${c.slot} is not connected (set YT_REFRESH_TOKEN_${c.slot}).`)
  const t = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env.YT_CLIENT_ID || '',
      client_secret: process.env.YT_CLIENT_SECRET || '',
      refresh_token: refresh,
      grant_type: 'refresh_token',
    }),
  }).then(r => r.json())
  if (!t.access_token) throw Error(`YouTube sign-in failed: ${t.error_description || t.error}`)
  return t.access_token
}

export async function upload(c, file, { title, caption, tags = [] }) {
  const auth = await accessToken(c)
  const size = fs.statSync(file).size
  const cleanTitle = String(title || 'Short').replace(/[<>]/g, '').slice(0, 100)
  const cleanDesc = String(caption || '').replace(/[<>]/g, '').slice(0, 4900)
  const start = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${auth}`,
      'content-type': 'application/json',
      'x-upload-content-type': 'video/mp4',
      'x-upload-content-length': String(size),
    },
    body: JSON.stringify({
      snippet: {
        title: cleanTitle,
        description: cleanDesc,
        tags: Array.isArray(tags) ? tags.slice(0, 15) : [],
        categoryId: '24',
      },
      status: {
        ...(Number.isInteger(c.publishHour)
          ? { privacyStatus: 'private', publishAt: nextAt(c.publishHour) }
          : { privacyStatus: c.privacy || process.env.YT_PRIVACY || 'private' }),
        selfDeclaredMadeForKids: false,
        containsSyntheticMedia: true,
      },
    }),
  })
  if (!start.ok) throw Error(`YouTube ${start.status}: ${(await start.text()).slice(0, 200)}`)
  const done = await fetch(start.headers.get('location'), {
    method: 'PUT',
    headers: { 'content-type': 'video/mp4' },
    body: fs.readFileSync(file),
  })
  if (!done.ok) throw Error(`YouTube upload ${done.status}: ${(await done.text()).slice(0, 200)}`)
  const data = await done.json()
  return { url: `https://youtube.com/shorts/${data.id}`, videoId: data.id }
}

// Fetch authenticated channel info + analytics (subscribers, views, video count, pfp)
export async function getChannelInfo(c) {
  const auth = await accessToken(c)
  const r = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true', {
    headers: { authorization: `Bearer ${auth}` },
  })
  if (!r.ok) throw Error(`YouTube channel fetch ${r.status}`)
  const item = (await r.json()).items?.[0]
  if (!item) throw Error('No YouTube channel found for this token.')
  return {
    externalId: item.id,
    name: item.snippet.title,
    handle: item.snippet.customUrl || '',
    avatar: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.default?.url || '',
    subscribers: Number(item.statistics.subscriberCount || 0),
    views: Number(item.statistics.viewCount || 0),
    videoCount: Number(item.statistics.videoCount || 0),
  }
}

// Public preview lookup by handle (@name), channel ID (UC...), or YouTube URL (uses YT_API_KEY)
export async function lookupChannel(input) {
  const key = process.env.YT_API_KEY
  if (!key) return null
  const raw = String(input || '').trim()
  let param = ''
  const idMatch = raw.match(/(UC[\w-]{20,})/)
  const handleMatch = raw.match(/@([\w.-]+)/)
  if (idMatch) param = `id=${encodeURIComponent(idMatch[1])}`
  else if (handleMatch) param = `forHandle=${encodeURIComponent(handleMatch[1])}`
  else if (/^[\w.-]{2,40}$/.test(raw)) param = `forHandle=${encodeURIComponent(raw)}`
  else return null
  const r = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&${param}&key=${encodeURIComponent(key)}`)
  if (!r.ok) return null
  const item = (await r.json()).items?.[0]
  if (!item) return null
  return {
    externalId: item.id,
    name: item.snippet.title,
    handle: item.snippet.customUrl || '',
    avatar: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.default?.url || '',
    subscribers: Number(item.statistics.subscriberCount || 0),
    views: Number(item.statistics.viewCount || 0),
    videoCount: Number(item.statistics.videoCount || 0),
  }
}

// List recent uploaded videos with live view/like/comment counts
export async function listVideos(c, maxResults = 15) {
  const auth = await accessToken(c)
  const ch = await fetch('https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true', {
    headers: { authorization: `Bearer ${auth}` },
  }).then(r => r.json())
  const uploadsId = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads
  if (!uploadsId) return []
  const pl = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=${maxResults}&playlistId=${uploadsId}`, {
    headers: { authorization: `Bearer ${auth}` },
  }).then(r => r.json())
  const ids = (pl.items || []).map(x => x.snippet.resourceId.videoId).filter(Boolean)
  if (!ids.length) return []
  const vids = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,status&id=${ids.join(',')}`, {
    headers: { authorization: `Bearer ${auth}` },
  }).then(r => r.json())
  return (vids.items || []).map(v => ({
    videoId: v.id,
    title: v.snippet.title,
    description: v.snippet.description || '',
    url: `https://youtube.com/shorts/${v.id}`,
    privacy: v.status?.privacyStatus || 'private',
    views: Number(v.statistics?.viewCount || 0),
    likes: Number(v.statistics?.likeCount || 0),
    comments: Number(v.statistics?.commentCount || 0),
    uploadedAt: Date.parse(v.snippet.publishedAt || '') || Date.now(),
  }))
}

export async function updateVideo(c, videoId, { title, description, privacy }) {
  const auth = await accessToken(c)
  const cur = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,status&id=${encodeURIComponent(videoId)}`, {
    headers: { authorization: `Bearer ${auth}` },
  }).then(r => r.json())
  const item = cur.items?.[0]
  if (!item) throw Error('Video not found on YouTube.')
  const body = {
    id: videoId,
    snippet: {
      title: (title || item.snippet.title).replace(/[<>]/g, '').slice(0, 100),
      description: (description ?? item.snippet.description ?? '').replace(/[<>]/g, ''),
      categoryId: item.snippet.categoryId || '24',
    },
    status: {
      privacyStatus: privacy || item.status?.privacyStatus || 'private',
      selfDeclaredMadeForKids: item.status?.selfDeclaredMadeForKids ?? false,
    },
  }
  const r = await fetch('https://www.googleapis.com/youtube/v3/videos?part=snippet,status', {
    method: 'PUT',
    headers: { authorization: `Bearer ${auth}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw Error(`YouTube update ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return r.json()
}

export async function deleteVideo(c, videoId) {
  const auth = await accessToken(c)
  const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(videoId)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${auth}` },
  })
  if (!r.ok && r.status !== 204) throw Error(`YouTube delete ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return true
}

// Posts a top-level CTA comment on an uploaded Short (e.g. "Comment PART 2!")
export async function postComment(c, videoId, text) {
  if (!videoId || !text) return null
  const auth = await accessToken(c)
  const r = await fetch('https://www.googleapis.com/youtube/v3/commentThreads?part=snippet', {
    method: 'POST',
    headers: { authorization: `Bearer ${auth}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      snippet: {
        videoId,
        topLevelComment: { snippet: { textOriginal: String(text).slice(0, 500) } },
      },
    }),
  })
  if (!r.ok) throw Error(`YouTube comment ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return r.json()
}
