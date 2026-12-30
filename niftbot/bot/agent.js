// AI Agent for #chat: users @mention the bot and give prompts/tasks naturally.
// Uses Gemini function calling to control channels, create videos, brainstorm ideas,
// research trends, check jobs, refresh analytics, and manage auto mode.
import { db, save } from './store.js'
import * as Q from './jobs.js'
import { STYLES } from './styles.js'
import { trend } from './story.js'
import { refreshChannelDashboard } from './server-setup.js'
import { getActiveSeries, startSeries, resetSeries, formatSeriesStatus } from './series.js'
import { formatLeaderboard } from './optimizer.js'

const TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'list_channels',
        description: 'List all connected YouTube and TikTok channels, their styles, mode (auto/manual), and IDs.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'create_video',
        description: 'Queue a new AI short video to be written, rendered, and posted/approved.',
        parameters: {
          type: 'OBJECT',
          properties: {
            channelId: { type: 'STRING', description: 'Channel ID to publish to (defaults to first channel).' },
            style: { type: 'STRING', description: `Style key (e.g. town, leftout, forget, horror, stick, anything3d).` },
            idea: { type: 'STRING', description: 'Story idea or full script (optional; blank lets AI invent one).' },
            roblox: { type: 'STRING', description: 'Optional Roblox usernames or IDs to star, comma-separated.' },
          },
        },
      },
      {
        name: 'research_trends',
        description: 'Search online for what is currently viral/trending for a video style and return an original idea.',
        parameters: {
          type: 'OBJECT',
          properties: {
            style: { type: 'STRING', description: 'Style key such as town, leftout, horror, comedy.' },
          },
          required: ['style'],
        },
      },
      {
        name: 'set_channel_mode',
        description: 'Enable or disable automatic mode (auto/manual) for a channel.',
        parameters: {
          type: 'OBJECT',
          properties: {
            channelId: { type: 'STRING', description: 'Channel ID.' },
            mode: { type: 'STRING', enum: ['auto', 'manual'], description: 'New mode.' },
          },
          required: ['channelId', 'mode'],
        },
      },
      {
        name: 'set_channel_style',
        description: 'Set the active video style for a channel.',
        parameters: {
          type: 'OBJECT',
          properties: {
            channelId: { type: 'STRING', description: 'Channel ID.' },
            style: { type: 'STRING', description: 'Style key from STYLES.' },
          },
          required: ['channelId', 'style'],
        },
      },
      {
        name: 'get_jobs',
        description: 'Check recent and active video rendering/publishing jobs.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'refresh_analytics',
        description: 'Refresh the channel analytics embed and Uploaded Videos thread for a channel.',
        parameters: {
          type: 'OBJECT',
          properties: {
            channelId: { type: 'STRING', description: 'Channel ID (defaults to first channel).' },
          },
        },
      },
      {
        name: 'get_series',
        description: 'Show the active multi-part series memory for a channel.',
        parameters: {
          type: 'OBJECT',
          properties: {
            channelId: { type: 'STRING', description: 'Channel ID (defaults to first channel).' },
          },
        },
      },
      {
        name: 'start_series',
        description: 'Start a new multi-part series on a channel and immediately queue Part 1.',
        parameters: {
          type: 'OBJECT',
          properties: {
            channelId: { type: 'STRING', description: 'Channel ID (defaults to first channel).' },
            title: { type: 'STRING', description: 'Series title.' },
            premise: { type: 'STRING', description: 'Core story idea/premise.' },
            style: { type: 'STRING', description: 'Style key (e.g. town, horror, leftout).' },
            totalParts: { type: 'NUMBER', description: 'How many parts (2 to 6).' },
          },
          required: ['title', 'premise'],
        },
      },
      {
        name: 'continue_series',
        description: 'Queue the next part of the active series for a channel.',
        parameters: {
          type: 'OBJECT',
          properties: {
            channelId: { type: 'STRING', description: 'Channel ID (defaults to first channel).' },
          },
        },
      },
      {
        name: 'reset_series',
        description: 'Archive/clear the active series memory for a channel so the next video starts fresh.',
        parameters: {
          type: 'OBJECT',
          properties: {
            channelId: { type: 'STRING', description: 'Channel ID (defaults to first channel).' },
          },
        },
      },
      {
        name: 'get_analytics_leaderboard',
        description: 'Show the cross-channel analytics leaderboard and top performing video style for each channel.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'set_crosspost',
        description: 'Link a channel to automatically cross-post rendered videos to another channel (e.g. YouTube -> TikTok). Renders once, posts to both.',
        parameters: {
          type: 'OBJECT',
          properties: {
            sourceChannelId: { type: 'STRING', description: 'Source channel ID.' },
            targetChannelIds: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Target channel IDs to also post to.' },
          },
          required: ['sourceChannelId', 'targetChannelIds'],
        },
      },
    ],
  },
]

async function executeTool(name, args, message, client) {
  if (name === 'list_channels') {
    return {
      channels: db.channels.map(c => ({
        id: c.id,
        name: c.name,
        platform: c.platform,
        mode: c.mode,
        styles: c.styles,
        connected: Q.connected(c),
        stats: c.stats || null,
      })),
    }
  }
  if (name === 'create_video') {
    const ch = (args.channelId && Q.channel(args.channelId)) || db.channels[0]
    if (!ch) return { error: 'No channels configured yet. Ask the user to add one first with /panel or the onboarding button.' }
    const style = STYLES[args.style] ? args.style : (ch.styles?.[0] || 'town')
    const j = Q.add({
      channels: [ch.id],
      style,
      idea: args.idea || '',
      roblox: args.roblox || '',
      replyTo: message.channel.id,
    })
    return { ok: true, jobId: j.id, channel: ch.name, style: STYLES[style].name, status: j.status }
  }
  if (name === 'research_trends') {
    const key = process.env.GEMINI_API_KEY
    if (!key) return { error: 'GEMINI_API_KEY is not set.' }
    const style = STYLES[args.style] ? args.style : 'town'
    const idea = await trend(key, style, db.channels[0])
    return { style: STYLES[style].name, idea }
  }
  if (name === 'set_channel_mode') {
    const ch = Q.channel(args.channelId) || db.channels[0]
    if (!ch) return { error: 'Channel not found.' }
    ch.mode = args.mode === 'auto' ? 'auto' : 'manual'
    ch.next = 0
    save()
    return { ok: true, channel: ch.name, mode: ch.mode }
  }
  if (name === 'set_channel_style') {
    const ch = Q.channel(args.channelId) || db.channels[0]
    if (!ch) return { error: 'Channel not found.' }
    if (!STYLES[args.style]) return { error: `Unknown style "${args.style}".` }
    ch.styles = [args.style]
    save()
    return { ok: true, channel: ch.name, style: STYLES[args.style].name }
  }
  if (name === 'get_jobs') {
    return { jobs: db.jobs.slice(-8).reverse().map(j => ({ id: j.id, status: j.status, title: j.title, progress: j.progress, style: j.style, error: j.error })) }
  }
  if (name === 'refresh_analytics') {
    const ch = (args.channelId && Q.channel(args.channelId)) || db.channels[0]
    if (!ch) return { error: 'Channel not found.' }
    const info = await refreshChannelDashboard(client, ch)
    return { ok: true, channel: ch.name, stats: info || ch.stats || 'Updated' }
  }
  if (name === 'get_series') {
    const ch = (args.channelId && Q.channel(args.channelId)) || db.channels[0]
    if (!ch) return { error: 'Channel not found.' }
    return { channel: ch.name, status: formatSeriesStatus(ch.id), active: getActiveSeries(ch.id) }
  }
  if (name === 'start_series') {
    const ch = (args.channelId && Q.channel(args.channelId)) || db.channels[0]
    if (!ch) return { error: 'Channel not found.' }
    const style = STYLES[args.style] ? args.style : (ch.styles?.[0] || 'town')
    const s = startSeries(ch.id, { title: args.title, premise: args.premise, style, totalParts: args.totalParts || 3 })
    const j = Q.add({ channels: [ch.id], style, idea: args.premise, forcedParts: s.totalParts, replyTo: message.channel.id })
    return { ok: true, series: s.title, totalParts: s.totalParts, part1JobId: j.id }
  }
  if (name === 'continue_series') {
    const ch = (args.channelId && Q.channel(args.channelId)) || db.channels[0]
    if (!ch) return { error: 'Channel not found.' }
    const active = getActiveSeries(ch.id)
    if (!active) return { error: `No active series on ${ch.name}. Start one first!` }
    const style = STYLES[active.style] ? active.style : (ch.styles?.[0] || 'town')
    const j = Q.add({ channels: [ch.id], style, idea: active.premise, replyTo: message.channel.id })
    return { ok: true, series: active.title, nextPart: active.currentPart + 1, totalParts: active.totalParts, jobId: j.id }
  }
  if (name === 'reset_series') {
    const ch = (args.channelId && Q.channel(args.channelId)) || db.channels[0]
    if (!ch) return { error: 'Channel not found.' }
    const old = resetSeries(ch.id)
    return { ok: true, archived: old?.title || null }
  }
  if (name === 'get_analytics_leaderboard') {
    return { leaderboard: formatLeaderboard() }
  }
  if (name === 'set_crosspost') {
    const src = Q.channel(args.sourceChannelId)
    if (!src) return { error: 'Source channel not found.' }
    const targets = (args.targetChannelIds || []).filter(id => id !== src.id && Q.channel(id))
    src.crossPostTo = targets
    save()
    return { ok: true, source: src.name, crossPostTo: targets.map(id => Q.channel(id)?.name) }
  }
  return { error: `Unknown tool: ${name}` }
}

export async function runAgent(message, promptText, client) {
  const key = process.env.GEMINI_API_KEY
  if (!key) {
    return 'Set `GEMINI_API_KEY` in `.env` to chat with the AI agent! You can still use `/panel`, `/create`, and `/help` anytime.'
  }
  const envModel = process.env.GEMINI_MODEL?.trim()
  const models = [...new Set([
    ...(envModel && envModel !== 'gemini-flash-latest' ? [envModel] : []),
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
    'gemini-3-flash-preview',
  ])]
  const systemInstruction = {
    parts: [{
      text: `You are an expert AI YouTube Shorts & TikTok studio manager and creative director inside Discord.
You control the user's Roblox/cartoon/AI video bot directly through your tools.
When the user asks you to make a video, check stats, change styles, toggle auto mode, or research trends, CALL THE TOOL right away instead of just talking about it.
Keep replies concise, energetic, and helpful. All available style keys: ${Object.keys(STYLES).join(', ')}.`,
    }],
  }
  const contents = [{ role: 'user', parts: [{ text: promptText || 'Hi, what can we make today?' }] }]

  for (let step = 0; step < 3; step++) {
    let data = null
    let lastError = ''
    for (const model of models) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ systemInstruction, contents, tools: TOOLS }),
          signal: AbortSignal.timeout(25000),
        })
        if (r.ok) {
          data = await r.json()
          break
        }
        const raw = await r.text()
        let msg = raw
        try { msg = JSON.parse(raw)?.error?.message || raw } catch {}
        lastError = `AI agent error (${r.status}, ${model}): ${String(msg).replace(/\s+/g, ' ').slice(0, 200)}`
        if (![404, 429, 500, 503].includes(r.status)) return lastError
      } catch (err) {
        lastError = `AI agent timeout/network error (${model}): ${String(err?.message || err).slice(0, 120)}`
        continue
      }
    }
    if (!data) return lastError || 'AI agent is temporarily busy — please try again in a moment.'
    const parts = data.candidates?.[0]?.content?.parts || []
    const call = parts.find(p => p.functionCall)
    if (!call) {
      return parts.map(p => p.text || '').join('').trim().slice(0, 1900) || 'Done!'
    }
    const { name, args = {} } = call.functionCall
    const toolResult = await executeTool(name, args, message, client).catch(e => ({ error: e.message }))
    contents.push({ role: 'model', parts })
    contents.push({ role: 'user', parts: [{ functionResponse: { name, response: toolResult } }] })
  }
  return 'Done executing your request!'
}
