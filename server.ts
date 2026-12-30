import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import express from 'express'
import type { Request, Response } from 'express'
import { Client, Events, GatewayIntentBits, MessageFlags, SlashCommandBuilder } from 'discord.js'
import { fileURLToPath } from 'node:url'
import { createServer as createViteServer } from 'vite'

// Load NiftBot core modules (ESM JS)
// @ts-ignore - JS modules imported from cloned NiftBot repo
import { db, save, guildState, DATA, OUT } from './niftbot/bot/store.js'
// @ts-ignore
import * as Q from './niftbot/bot/jobs.js'
// @ts-ignore
import { handle, result, screen, finalizeOnboardingAuto } from './niftbot/bot/ui.js'
// @ts-ignore
import { onGuildJoin, refreshChannelDashboard } from './niftbot/bot/server-setup.js'
// @ts-ignore
import { runAgent } from './niftbot/bot/agent.js'
// @ts-ignore
import { provider as ttsProvider, keyStats, VOICES, ELEVENLABS_VOICES } from './niftbot/bot/tts.js'
// @ts-ignore
import { STYLES as RAW_STYLES } from './niftbot/bot/styles.js'
// @ts-ignore
import { refreshAllDashboards, postDailyDigest, sendDailyBackup } from './niftbot/bot/digest.js'

const STYLES = RAW_STYLES as Record<string, any>

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STORIES_DIR = path.join(__dirname, 'niftbot', 'stories')
const PORT = Number(process.env.PORT) || 3000
const STARTED_AT = Date.now()

type LogLevel = 'info' | 'warn' | 'error' | 'discord' | 'job'
interface LogEntry {
  id: number
  ts: string
  level: LogLevel
  message: string
}

let logSeq = 1
const logs: LogEntry[] = []
const sseClients = new Set<Response>()

function pushLog(level: LogLevel, message: string) {
  const safe = sanitizeLog(String(message)).replace(/\s+/g, ' ').trim()
  const entry: LogEntry = { id: logSeq++, ts: new Date().toISOString(), level, message: safe }
  logs.push(entry)
  if (logs.length > 250) logs.shift()
  const payload = `data: ${JSON.stringify(entry)}\n\n`
  for (const res of sseClients) {
    res.write(payload)
  }
  const prefix = `[NiftBot:${level}]`
  if (level === 'error') console.error(prefix, safe)
  else if (level === 'warn') console.warn(prefix, safe)
  else console.log(prefix, safe)
}

function sanitizeLog(text: string): string {
  const secrets = [
    process.env.DISCORD_TOKEN,
    process.env.GEMINI_API_KEY,
    process.env.ELEVENLABS_API_KEY,
    process.env.YT_API_KEY,
    process.env.YT_CLIENT_SECRET,
    process.env.TT_CLIENT_SECRET,
  ].filter((s): s is string => Boolean(s && s.length > 8))
  let out = text
  for (const secret of secrets) {
    out = out.split(secret).join('[REDACTED]')
  }
  return out
}

const allowedOwners = () =>
  (process.env.OWNER_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

function getSecretChecks() {
  const hasDiscordToken = Boolean(process.env.DISCORD_TOKEN?.trim())
  const hasOwnerIds = allowedOwners().length > 0
  const hasChannelId = Boolean(process.env.DISCORD_CHANNEL_ID?.trim())
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim())
  const ks = keyStats()
  const hasElevenLabs = (ks?.total || 0) > 0
  const hasYouTube = Boolean(
    process.env.YT_CLIENT_ID?.trim() &&
      process.env.YT_CLIENT_SECRET?.trim() &&
      Object.keys(process.env).some((k) => k.startsWith('YT_REFRESH_TOKEN_') && process.env[k]?.trim())
  )
  const hasTikTok = Boolean(
    process.env.TT_CLIENT_KEY?.trim() &&
      process.env.TT_CLIENT_SECRET?.trim() &&
      Object.keys(process.env).some((k) => k.startsWith('TT_REFRESH_TOKEN_') && process.env[k]?.trim())
  )

  return [
    {
      key: 'DISCORD_TOKEN',
      label: 'Discord Bot Token',
      group: 'Discord',
      required: true,
      configured: hasDiscordToken,
      note: 'Bot token from discord.com/developers/applications',
    },
    {
      key: 'OWNER_IDS',
      label: 'Owner Discord User ID(s)',
      group: 'Discord',
      required: true,
      configured: hasOwnerIds,
      note: 'Comma-separated Discord user IDs allowed to control the bot',
    },
    {
      key: 'DISCORD_CHANNEL_ID',
      label: 'Default Channel ID',
      group: 'Discord',
      required: false,
      configured: hasChannelId,
      note: 'Optional channel ID where auto-generated videos post for approval',
    },
    {
      key: 'GEMINI_API_KEY',
      label: 'Gemini API Key',
      group: 'AI & Voice',
      required: true,
      configured: hasGemini,
      note: 'Powers AI story writing, #chat agent, and Gemini TTS fallback',
    },
    {
      key: 'ELEVENLABS_API_KEY',
      label: 'ElevenLabs API Key(s)',
      group: 'AI & Voice',
      required: false,
      configured: hasElevenLabs,
      note: `Supports up to 50 rotating keys (${ks?.healthy || 0}/${ks?.total || 0} healthy)`,
    },
    {
      key: 'YT_CLIENT_ID / YT_CLIENT_SECRET / YT_REFRESH_TOKEN_1',
      label: 'YouTube Data API v3',
      group: 'Publishing',
      required: false,
      configured: hasYouTube,
      note: 'Enables direct YouTube Shorts uploads, comments, and analytics',
    },
    {
      key: 'TT_CLIENT_KEY / TT_CLIENT_SECRET / TT_REFRESH_TOKEN_1',
      label: 'TikTok Content Posting API',
      group: 'Publishing',
      required: false,
      configured: hasTikTok,
      note: 'Enables TikTok draft inbox uploads and stats',
    },
  ]
}

function detectChromiumBinary(): string | null {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/ms-playwright'
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter((s): s is string => Boolean(s))
  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }
  try {
    for (const entry of fs.readdirSync(base)) {
      const fullBin = `${base}/${entry}/chrome-linux64/chrome`
      const shellBin = `${base}/${entry}/chrome-headless-shell-linux64/chrome-headless-shell`
      if (fs.existsSync(fullBin)) return fullBin
      if (fs.existsSync(shellBin)) return shellBin
    }
  } catch {
    // ignore missing dir
  }
  return null
}

// Discord Bot lifecycle management
type BotState = 'awaiting_credentials' | 'connecting' | 'online' | 'error' | 'stopped'
let botState: BotState = 'awaiting_credentials'
let botError: string | null = null
let botConnectedAt: number | null = null
let limitedIntents = false
let discordClient: Client | null = null
let lastTick = Date.now()
let timers: ReturnType<typeof setInterval>[] = []

const progressMsgs = new Map<string, any>()
const lastEdit = new Map<string, number>()

const commands = [
  ['panel', 'Open the dashboard'],
  ['create', 'Make a video'],
  ['help', 'How to use the bot'],
].map(([n, d]) => new SlashCommandBuilder().setName(n).setDescription(d))

// Wire queue callbacks once
Q.onNotify(async (j: any) => {
  pushLog('job', `Job ${j.id} status -> ${j.status}${j.error ? ` (${j.error})` : ''}`)
  if (!discordClient || !discordClient.isReady()) return
  const id = j.replyTo || process.env.DISCORD_CHANNEL_ID
  if (!id) {
    pushLog('warn', `Job ${j.id} finished (${j.status}). Set DISCORD_CHANNEL_ID for automatic Discord posts.`)
    return
  }
  try {
    const channel: any = await discordClient.channels.fetch(id)
    await channel.send(await result(j))
  } catch (e: any) {
    pushLog('error', `Could not post job ${j.id} to Discord: ${e.message}`)
  }
})

Q.onPublish(async (c: any) => {
  pushLog('job', `Published video to ${c.name} (${c.platform})`)
  if (!discordClient || !discordClient.isReady()) return
  await refreshChannelDashboard(discordClient, c).catch((e: any) =>
    pushLog('error', `Analytics refresh error: ${e.message}`)
  )
})

Q.onProgress(async (j: any, pct: number, label: string) => {
  if (pct === 10 || pct === 20 || pct === 100 || pct % 20 === 0) {
    pushLog('job', `[${j.id}] ${pct}% — ${label}`)
  }
  if (!discordClient || !discordClient.isReady()) return
  const chId = j.replyTo || process.env.DISCORD_CHANNEL_ID
  if (!chId) return
  const now = Date.now()
  if (pct < 100 && now - (lastEdit.get(j.id) || 0) < 3500) return
  lastEdit.set(j.id, now)
  const filled = Math.min(10, Math.max(0, Math.round(pct / 10)))
  const bar = '█'.repeat(filled) + '░'.repeat(10 - filled)
  const payload = screen([`### Rendering Job \`${j.id}\`\n\`[${bar}]\` **${pct}%**\n${label}`], pct >= 100 ? 0x57f287 : 0x5865f2)
  try {
    let msg = progressMsgs.get(j.id)
    if (!msg) {
      const ch: any = await discordClient.channels.fetch(chId)
      msg = await ch.send(payload)
      progressMsgs.set(j.id, msg)
    } else {
      await msg.edit(payload)
    }
    if (pct >= 100) {
      progressMsgs.delete(j.id)
      lastEdit.delete(j.id)
    }
  } catch (e: any) {
    pushLog('warn', `Progress update skipped: ${e.message}`)
  }
})

function clearTimers() {
  for (const t of timers) clearInterval(t)
  timers = []
}

function startQueueTimers() {
  clearTimers()
  timers.push(
    setInterval(() => {
      lastTick = Date.now()
      Q.tick()
    }, 60_000)
  )
  timers.push(
    setInterval(() => {
      if (discordClient?.isReady()) refreshAllDashboards(discordClient).catch((e: any) => pushLog('error', e.message))
    }, 6 * 3600 * 1000)
  )
  timers.push(
    setInterval(() => {
      if (discordClient?.isReady()) {
        postDailyDigest(discordClient).catch((e: any) => pushLog('error', e.message))
        sendDailyBackup(discordClient).catch((e: any) => pushLog('error', e.message))
      }
    }, 24 * 3600 * 1000)
  )
}

async function stopDiscordBot(nextState: BotState = 'stopped') {
  clearTimers()
  if (discordClient) {
    try {
      discordClient.destroy()
    } catch {
      // ignore
    }
    discordClient = null
  }
  botConnectedAt = null
  botState = nextState
  pushLog('info', 'Discord bot client stopped.')
}

async function connectWithIntents(token: string, includeMessageContent: boolean): Promise<{ ok: boolean; state: BotState; message?: string }> {
  const intents = [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    ...(includeMessageContent ? [GatewayIntentBits.MessageContent] : []),
  ]

  const client = new Client({ intents })
  discordClient = client

  client.once(Events.ClientReady, async () => {
    try {
      await client.application?.commands.set(commands)
      botState = 'online'
      botConnectedAt = Date.now()
      botError = null
      limitedIntents = !includeMessageContent
      Q.recover()
      Q.work()
      startQueueTimers()
      const modeNote = includeMessageContent
        ? 'Full intents active.'
        : 'Connected without Message Content Intent (slash commands active; enable Message Content Intent in Discord Developer Portal for @mention chat & text replies).'
      pushLog(
        includeMessageContent ? 'discord' : 'warn',
        `Online as ${client.user?.tag} across ${client.guilds.cache.size} server(s). Registered /panel, /create, /help. ${modeNote}`
      )
    } catch (e: any) {
      botError = e.message
      pushLog('error', `Command registration failed: ${e.message}`)
    }
  })

  client.on(Events.GuildCreate, (guild) => {
    pushLog('discord', `Joined server: ${guild.name} (${guild.id})`)
    onGuildJoin(guild, client).catch((e: any) => pushLog('error', `Onboarding greeting failed: ${e.message}`))
  })

  client.on(Events.Error, (err) => {
    pushLog('error', `Discord client error: ${err.message}`)
  })

  client.on(Events.ShardDisconnect, (event) => {
    if (includeMessageContent && event.code === 4014) return
    pushLog('warn', `Discord shard disconnected (code ${event.code}).`)
  })

  client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot || !message.guild) return
    if (!allowedOwners().includes(message.author.id)) return
    const text = message.content.trim()
    if (!text) return
    const gs = guildState(message.guild.id)

    if (gs.step === 'ask_auto' && gs.pending?.channelId && /^(yes|no|y|n)\b/i.test(text)) {
      const isAuto = /^(yes|y)\b/i.test(text)
      pushLog('discord', `Onboarding reply from ${message.author.tag}: auto=${isAuto}`)
      await finalizeOnboardingAuto(gs.pending.channelId, isAuto, message.guild, (msg: any) => message.reply(msg))
      return
    }

    if (client.user && message.mentions.has(client.user)) {
      const cleanPrompt = text.replace(new RegExp(`<@!?${client.user.id}>`, 'g'), '').trim()
      pushLog('discord', `@mention from ${message.author.tag}: "${cleanPrompt.slice(0, 80)}"`)
      await message.channel.sendTyping().catch(() => {})
      try {
        const reply = await runAgent(message, cleanPrompt, client)
        await message.reply(reply)
      } catch (e: any) {
        pushLog('error', `Agent error: ${e.message}`)
        await message.reply(`Something went wrong: ${e.message.slice(0, 200)}`)
      }
    }
  })

  client.on(Events.InteractionCreate, (i) =>
    handle(i).catch(async (e: any) => {
      pushLog('error', `Interaction error: ${e.message}`)
      if (!i.isRepliable()) return
      const msg = {
        ...screen(['Something went wrong. Try again.']),
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      }
      await (i.replied || i.deferred ? i.followUp(msg) : i.reply(msg)).catch(() => {})
    })
  )

  try {
    await client.login(token)
    return { ok: true, state: botState }
  } catch (e: any) {
    try {
      client.destroy()
    } catch {
      // ignore destroy errors on failed login
    }
    if (discordClient === client) discordClient = null
    const message = String(e?.message || e)
    if (includeMessageContent && /disallowed intents/i.test(message)) {
      pushLog(
        'warn',
        'Message Content Intent is disabled in the Discord Developer Portal. Retrying connection with standard intents so slash commands go live...'
      )
      return connectWithIntents(token, false)
    }
    botState = 'error'
    botError = message
    limitedIntents = false
    pushLog('error', `Discord login failed: ${message}`)
    return { ok: false, state: botState, message }
  }
}

async function startDiscordBot() {
  const token = process.env.DISCORD_TOKEN?.trim()
  const owners = allowedOwners()

  if (!token || owners.length === 0) {
    const missing = [!token && 'DISCORD_TOKEN', owners.length === 0 && 'OWNER_IDS'].filter(Boolean).join(', ')
    botState = 'awaiting_credentials'
    botError = null
    limitedIntents = false
    pushLog('warn', `Waiting for Discord secrets (${missing}) before connecting live.`)
    return { ok: false, state: botState, message: `Missing required environment secret(s): ${missing}` }
  }

  await stopDiscordBot('connecting')
  botError = null
  limitedIntents = false
  pushLog('discord', 'Connecting to Discord Gateway...')
  return connectWithIntents(token, true)
}

function serializeJob(j: any) {
  const fileName = j.file ? path.basename(j.file) : null
  const thumbName = j.thumb ? path.basename(j.thumb) : null
  const noBgmName = j.noBgmFile ? path.basename(j.noBgmFile) : null
  return {
    id: j.id,
    status: j.status,
    progress: j.progress || 0,
    style: j.style,
    styleName: STYLES[j.style]?.name || j.style,
    idea: j.idea || '',
    title: j.title || j.uploadMeta?.title || j.meta?.title || '',
    channels: j.channels || [],
    auto: Boolean(j.auto),
    seconds: j.seconds || null,
    sfxCues: j.sfxCues || 0,
    tries: j.tries || 0,
    error: j.error || null,
    results: j.results || {},
    created: j.created,
    videoUrl: fileName && fs.existsSync(path.join(OUT, fileName)) ? `/api/media/${encodeURIComponent(fileName)}` : null,
    noBgmUrl: noBgmName && fs.existsSync(path.join(OUT, noBgmName)) ? `/api/media/${encodeURIComponent(noBgmName)}` : null,
    thumbUrl: thumbName && fs.existsSync(path.join(OUT, thumbName)) ? `/api/media/${encodeURIComponent(thumbName)}` : null,
    storyPreview: typeof j.story === 'string' ? j.story.slice(0, 600) : null,
  }
}

function listStories() {
  if (!fs.existsSync(STORIES_DIR)) return []
  return fs
    .readdirSync(STORIES_DIR)
    .filter((f) => f.endsWith('.txt'))
    .sort()
    .map((file) => {
      const content = fs.readFileSync(path.join(STORIES_DIR, file), 'utf8')
      const titleMatch = content.match(/^title:\s*(.+)$/m)
      const lookMatch = content.match(/^look:\s*(.+)$/m)
      return {
        file,
        title: titleMatch ? titleMatch[1].trim() : file.replace(/^\d+\s+/, '').replace(/\.txt$/, ''),
        look: lookMatch ? lookMatch[1].trim() : '3d',
        excerpt: content
          .split('\n')
          .filter((l) => l.trim() && !l.startsWith('---') && !/^[a-z]+:/.test(l))
          .slice(0, 3)
          .join(' ')
          .slice(0, 180),
        content,
      }
    })
}

function getHealthPayload() {
  return {
    ok: true,
    status: botState === 'online' ? 'online' : botState,
    uptimeSeconds: Math.floor((Date.now() - STARTED_AT) / 1000),
    timestamp: new Date().toISOString(),
    bot: discordClient?.user?.tag || botState,
    guilds: discordClient?.guilds.cache.size || 0,
    channels: db.channels.length,
    queue: db.jobs.filter((j: any) => ['queued', 'writing', 'rendering', 'publishing'].includes(j.status)).length,
    activeSeries: Object.values(db.series || {}).filter((b: any) => b?.active).length,
    ttsProvider: ttsProvider(),
    elevenlabsKeys: keyStats(),
    paused: Boolean(db.paused),
    limitedIntents,
    lastTick: new Date(lastTick).toISOString(),
  }
}

async function main() {
  const app = express()
  app.use(express.json({ limit: '1mb' }))

  // Health endpoints (UptimeRobot ready)
  app.get(['/health', '/ping'], (_req, res) => {
    res.setHeader('cache-control', 'no-store')
    res.json(getHealthPayload())
  })

  // Main status endpoint
  app.get('/api/status', (_req, res) => {
    const guilds = discordClient?.isReady()
      ? discordClient.guilds.cache.map((g) => ({
          id: g.id,
          name: g.name,
          memberCount: g.memberCount,
          iconUrl: g.iconURL({ size: 64 }) || null,
        }))
      : []

    const styles = Object.entries(STYLES).map(([key, val]: [string, any]) => ({
      key,
      name: val.name,
      group: val.group,
      voice: val.voice,
      music: val.music,
      look: val.look || '3d',
      brief: val.brief,
    }))

    res.json({
      repoUrl: 'https://github.com/darkdoodfromar5454-rgb/NiftBot',
      botState,
      botError,
      limitedIntents,
      botTag: discordClient?.user?.tag || null,
      botId: discordClient?.user?.id || null,
      botAvatarUrl: discordClient?.user?.displayAvatarURL({ size: 128 }) || null,
      connectedAt: botConnectedAt ? new Date(botConnectedAt).toISOString() : null,
      uptimeSeconds: Math.floor((Date.now() - STARTED_AT) / 1000),
      lastTick: new Date(lastTick).toISOString(),
      paused: Boolean(db.paused),
      guilds,
      commands: [
        { name: '/panel', description: 'Open the interactive Discord dashboard' },
        { name: '/create', description: 'Generate & render a new vertical short video' },
        { name: '/help', description: 'Show commands and setup instructions' },
        { name: '@NiftBot', description: 'Talk to the AI assistant inside #chat' },
      ],
      counts: {
        guilds: guilds.length,
        channels: db.channels.length,
        videos: db.videos.length,
        jobsTotal: db.jobs.length,
        jobsActive: db.jobs.filter((j: any) => ['queued', 'writing', 'rendering', 'publishing'].includes(j.status)).length,
        jobsApproval: db.jobs.filter((j: any) => j.status === 'approval').length,
        jobsDone: db.jobs.filter((j: any) => j.status === 'done').length,
        activeSeries: Object.values(db.series || {}).filter((b: any) => b?.active).length,
      },
      secrets: getSecretChecks(),
      runtime: {
        node: process.version,
        ttsProvider: ttsProvider(),
        elevenlabsKeys: keyStats(),
        geminiModel: process.env.GEMINI_MODEL || 'gemini-flash-latest',
        chromiumReady: Boolean(detectChromiumBinary()),
        videoFps: Number(process.env.VIDEO_FPS) || 30,
        videoPreset: process.env.VIDEO_PRESET || 'veryfast',
        dualExport: process.env.DUAL_EXPORT !== 'false',
        bgmEnabled: process.env.BGM_ENABLED !== 'false',
        sfxEnabled: process.env.SFX_ENABLED !== 'false',
        autoComment: process.env.AUTO_COMMENT !== 'false',
        tzName: process.env.TZ_NAME || 'Africa/Cairo',
        dataDir: path.relative(__dirname, DATA) || 'niftbot/bot/data',
        healthUrl: `${process.env.APP_URL || `http://localhost:${PORT}`}/health`,
      },
      styles,
      voices: VOICES,
      elevenlabsVoices: Object.keys(ELEVENLABS_VOICES),
    })
  })

  // Jobs API
  app.get('/api/jobs', (_req, res) => {
    const items = [...db.jobs].sort((a: any, b: any) => (b.created || 0) - (a.created || 0)).map(serializeJob)
    res.json({ jobs: items })
  })

  app.post('/api/jobs', (req: Request, res: Response) => {
    const { style, idea = '', channelId, storyText, roblox = '' } = req.body || {}
    const pickedStyle = style && STYLES[style] ? style : 'aura'
    const targetChannels = channelId ? [String(channelId)] : db.channels[0]?.id ? [db.channels[0].id] : []

    if (storyText && typeof storyText === 'string') {
      // Queue directly with a provided preset story script (skips AI writing if desired)
      const id = crypto.randomUUID().slice(0, 8)
      const titleMatch = storyText.match(/^title:\s*(.+)$/m)
      const j = {
        id,
        channels: targetChannels,
        style: pickedStyle,
        idea: String(idea || '').slice(0, 500),
        roblox: String(roblox || '').slice(0, 80),
        auto: false,
        forcedParts: null,
        replyTo: process.env.DISCORD_CHANNEL_ID || undefined,
        story: storyText,
        title: titleMatch ? titleMatch[1].trim() : 'Studio Preset',
        status: 'queued',
        progress: 0,
        created: Date.now(),
      }
      db.jobs.push(j)
      save()
      setImmediate(() => Q.work())
      pushLog('job', `Queued preset render job ${id} (${pickedStyle})`)
      return res.status(201).json({ job: serializeJob(j) })
    }

    const j = Q.add({
      channels: targetChannels,
      style: pickedStyle,
      idea: String(idea || '').slice(0, 500),
      roblox: String(roblox || '').slice(0, 80),
      auto: false,
      replyTo: process.env.DISCORD_CHANNEL_ID || undefined,
    })
    pushLog('job', `Queued job ${j.id} (${pickedStyle})${idea ? `: "${String(idea).slice(0, 60)}"` : ''}`)
    return res.status(201).json({ job: serializeJob(j) })
  })

  app.post('/api/jobs/:id/cancel', (req, res) => {
    const ok = Q.cancel(req.params.id)
    if (!ok) return res.status(404).json({ error: 'Job cannot be cancelled or was not found' })
    pushLog('job', `Cancelled job ${req.params.id}`)
    return res.json({ ok: true })
  })

  app.post('/api/jobs/:id/publish', async (req, res) => {
    const j = Q.job(req.params.id)
    if (!j || j.status !== 'approval') {
      return res.status(400).json({ error: 'Job is not awaiting approval' })
    }
    Q.publish(j).catch((e: any) => pushLog('error', `Publish failed for ${j.id}: ${e.message}`))
    return res.json({ ok: true })
  })

  app.delete('/api/jobs/:id', (req, res) => {
    const idx = db.jobs.findIndex((j: any) => j.id === req.params.id)
    if (idx === -1) return res.status(404).json({ error: 'Job not found' })
    const j = db.jobs[idx]
    if (['writing', 'rendering', 'publishing'].includes(j.status)) {
      return res.status(409).json({ error: 'Cancel the job before deleting it' })
    }
    db.jobs.splice(idx, 1)
    save()
    return res.json({ ok: true })
  })

  // Built-in story presets
  app.get('/api/stories', (_req, res) => {
    res.json({ stories: listStories() })
  })

  // Channels & series API
  app.get('/api/channels', (_req, res) => {
    const channels = db.channels.map((c: any) => ({
      ...c,
      connected: Q.connected(c),
      series: db.series?.[c.id] || null,
    }))
    res.json({ channels, series: db.series || {} })
  })

  app.post('/api/channels', (req: Request, res: Response) => {
    const { name, platform = 'youtube', slot = 1, approval = true, captions = 'word', quality = 'standard', daily = 1, hour = 18 } = req.body || {}
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Channel name is required' })
    }
    if (!['youtube', 'tiktok'].includes(platform)) {
      return res.status(400).json({ error: 'Platform must be youtube or tiktok' })
    }
    const channel = {
      id: crypto.randomUUID().slice(0, 8),
      name: name.trim().slice(0, 60),
      platform,
      slot: Math.max(1, Math.min(20, Number(slot) || 1)),
      approval: Boolean(approval),
      captions: captions === 'line' ? 'line' : 'word',
      quality: quality === 'high' ? 'high' : 'standard',
      daily: Math.max(0, Math.min(6, Number(daily) || 0)),
      hour: Math.max(0, Math.min(23, Number(hour) || 18)),
      privacy: process.env.YT_PRIVACY || 'private',
      createdAt: Date.now(),
    }
    db.channels.push(channel)
    save()
    pushLog('info', `Added ${platform} channel profile "${channel.name}" (slot ${channel.slot})`)
    return res.status(201).json({ channel: { ...channel, connected: Q.connected(channel), series: null } })
  })

  app.delete('/api/channels/:id', (req, res) => {
    const idx = db.channels.findIndex((c: any) => c.id === req.params.id)
    if (idx === -1) return res.status(404).json({ error: 'Channel not found' })
    const [removed] = db.channels.splice(idx, 1)
    save()
    pushLog('info', `Removed channel profile "${removed.name}"`)
    return res.json({ ok: true })
  })

  app.post('/api/channels/:id/toggle-series', (req, res) => {
    const id = req.params.id
    if (!db.series?.[id]) return res.status(404).json({ error: 'No active series found for this channel' })
    db.series[id].active = !db.series[id].active
    save()
    return res.json({ series: db.series[id] })
  })

  // Videos history
  app.get('/api/videos', (_req, res) => {
    const videos = [...db.videos].sort((a: any, b: any) => (b.uploadedAt || 0) - (a.uploadedAt || 0))
    res.json({ videos })
  })

  // Logs & SSE stream
  app.get('/api/logs', (_req, res) => {
    res.json({ logs })
  })

  app.get('/api/logs/stream', (req, res) => {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    })
    res.write(`data: ${JSON.stringify({ id: 0, ts: new Date().toISOString(), level: 'info', message: 'Connected to live NiftBot log stream.' })}\n\n`)
    sseClients.add(res)
    req.on('close', () => sseClients.delete(res))
  })

  // Bot control actions
  app.post('/api/bot/control', async (req: Request, res: Response) => {
    const { action } = req.body || {}
    switch (action) {
      case 'start':
        return res.json(await startDiscordBot())
      case 'stop':
        await stopDiscordBot('stopped')
        return res.json({ ok: true, state: botState })
      case 'restart':
        return res.json(await startDiscordBot())
      case 'pause':
        db.paused = true
        save()
        pushLog('info', 'Automated schedule paused.')
        return res.json({ ok: true, paused: true })
      case 'resume':
        db.paused = false
        save()
        pushLog('info', 'Automated schedule resumed.')
        return res.json({ ok: true, paused: false })
      case 'tick':
        lastTick = Date.now()
        Q.tick()
        Q.work()
        pushLog('info', 'Ran manual scheduler tick.')
        return res.json({ ok: true, lastTick: new Date(lastTick).toISOString() })
      default:
        return res.status(400).json({ error: 'Invalid control action' })
    }
  })

  // Safe rendered media serving (.mp4 / .jpg only)
  app.get('/api/media/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename)
    if (!/\.(mp4|jpg|jpeg|png)$/i.test(safeName)) {
      return res.status(400).json({ error: 'Unsupported media file' })
    }
    const target = path.join(OUT, safeName)
    if (!target.startsWith(OUT) || !fs.existsSync(target)) {
      return res.status(404).json({ error: 'Media file not found' })
    }
    return res.sendFile(target)
  })

  // Serve original SpiritReels 3D studio under /studio
  app.use('/studio', express.static(path.join(__dirname, 'niftbot')))

  // Vite dev middleware or static dist
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(__dirname, 'dist')
    app.use(express.static(distDir))
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'))
    })
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  }

  app.listen(PORT, '0.0.0.0', () => {
    pushLog('info', `NiftBot Studio server listening on http://0.0.0.0:${PORT} (/health ready)`)
    const chromeBin = detectChromiumBinary()
    pushLog(chromeBin ? 'info' : 'warn', chromeBin ? `Headless Chromium ready: ${chromeBin}` : 'Chromium binary not found — video rendering will fail until Playwright Chromium is installed.')
    startDiscordBot().catch((e) => pushLog('error', `Initial Discord start error: ${e.message}`))
  })
}

process.on('unhandledRejection', (err: any) => {
  pushLog('error', `Unhandled rejection: ${err?.message || err}`)
})

const shutdown = async () => {
  pushLog('info', 'Shutting down cleanly...')
  await stopDiscordBot('stopped')
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

main().catch((err) => {
  console.error('Fatal server startup error:', err)
  process.exit(1)
})
