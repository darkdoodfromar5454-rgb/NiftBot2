import fs from 'node:fs'
import { Client, Events, GatewayIntentBits, MessageFlags, SlashCommandBuilder } from 'discord.js'
if (fs.existsSync(new URL('.env', import.meta.url))) process.loadEnvFile(new URL('.env', import.meta.url))
// Imported after .env so every module sees the environment variables
const { handle, result, screen, finalizeOnboardingAuto } = await import('./ui.js')
const Q = await import('./jobs.js')
const { db, guildState } = await import('./store.js')
const { onGuildJoin, refreshChannelDashboard } = await import('./server-setup.js')
const { runAgent } = await import('./agent.js')
const { startHealthServer } = await import('./health.js')
const { provider: ttsProvider, keyStats } = await import('./tts.js')
const { refreshAllDashboards, postDailyDigest, sendDailyBackup } = await import('./digest.js')

const { DISCORD_TOKEN, OWNER_IDS } = process.env
if (!DISCORD_TOKEN || !OWNER_IDS) throw Error('Set DISCORD_TOKEN and OWNER_IDS. See .env.example.')

const allowedOwners = () => (process.env.OWNER_IDS || '').split(',').map(s => s.trim()).filter(Boolean)

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
})

const commands = [
  ['panel', 'Open the dashboard'],
  ['create', 'Make a video'],
  ['help', 'How to use the bot'],
].map(([n, d]) => new SlashCommandBuilder().setName(n).setDescription(d))

let lastTick = Date.now()
const healthServer = startHealthServer(() => ({
  bot: client.user?.tag || 'starting',
  guilds: client.guilds.cache.size,
  channels: db.channels.length,
  queue: db.jobs.filter(j => ['queued', 'writing', 'rendering', 'publishing'].includes(j.status)).length,
  activeSeries: Object.values(db.series || {}).filter(b => b?.active).length,
  ttsProvider: ttsProvider(),
  elevenlabsKeys: keyStats(),
  paused: db.paused,
  lastTick: new Date(lastTick).toISOString(),
}))

Q.onNotify(async j => {
  const id = j.replyTo || process.env.DISCORD_CHANNEL_ID
  if (!id) return console.log(`Job ${j.id} is ${j.status}. Set DISCORD_CHANNEL_ID to get automatic videos in Discord.`)
  try {
    const channel = await client.channels.fetch(id)
    await channel.send(await result(j))
  } catch (e) {
    console.error('Could not post to Discord:', e.message)
  }
})

Q.onPublish(async c => {
  await refreshChannelDashboard(client, c).catch(e => console.error('Analytics refresh error:', e.message))
})

// Live Render Progress Bar edited in place in Discord (rate-limited to avoid 429s)
const progressMsgs = new Map()
const lastEdit = new Map()
Q.onProgress(async (j, pct, label) => {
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
      const ch = await client.channels.fetch(chId)
      msg = await ch.send(payload)
      progressMsgs.set(j.id, msg)
    } else {
      await msg.edit(payload)
    }
    if (pct >= 100) {
      progressMsgs.delete(j.id)
      lastEdit.delete(j.id)
    }
  } catch (e) {
    console.warn('Progress update skipped:', e.message)
  }
})

client.once(Events.ClientReady, async () => {
  await client.application.commands.set(commands)
  Q.recover()
  Q.work()
  setInterval(() => {
    lastTick = Date.now()
    Q.tick()
  }, 60000)
  // Auto-refresh analytics dashboards every 6 hours
  setInterval(() => refreshAllDashboards(client).catch(console.error), 6 * 3600 * 1000)
  // Daily digest summary in #chat + safe state backup snapshot every 24 hours
  setInterval(() => {
    postDailyDigest(client).catch(console.error)
    sendDailyBackup(client).catch(console.error)
  }, 24 * 3600 * 1000)
  console.log(`Ready as ${client.user.tag}`)
})

client.on(Events.GuildCreate, guild => {
  onGuildJoin(guild, client).catch(e => console.error('Onboarding greeting failed:', e.message))
})

client.on(Events.MessageCreate, async message => {
  if (message.author.bot || !message.guild) return
  if (!allowedOwners().includes(message.author.id)) return

  const text = message.content.trim()
  const gs = guildState(message.guild.id)

  // Support replying "Yes" / "No" during onboarding auto-mode step
  if (gs.step === 'ask_auto' && gs.pending?.channelId && /^(yes|no|y|n)\b/i.test(text)) {
    const isAuto = /^(yes|y)\b/i.test(text)
    await finalizeOnboardingAuto(gs.pending.channelId, isAuto, message.guild, msg => message.reply(msg))
    return
  }

  // @mention AI agent/assistant in #chat (or any server channel)
  if (message.mentions.has(client.user)) {
    const cleanPrompt = text.replace(new RegExp(`<@!?${client.user.id}>`, 'g'), '').trim()
    await message.channel.sendTyping().catch(() => {})
    try {
      const reply = await runAgent(message, cleanPrompt, client)
      await message.reply(reply)
    } catch (e) {
      console.error('Agent error:', e)
      await message.reply(`Something went wrong: ${e.message.slice(0, 200)}`)
    }
  }
})

client.on(Events.InteractionCreate, i =>
  handle(i).catch(async e => {
    console.error(e)
    const msg = { ...screen(['Something went wrong. Try again.']), flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral }
    await (i.replied || i.deferred ? i.followUp(msg) : i.reply(msg)).catch(() => {})
  })
)

const shutdown = () => {
  console.log('Shutting down cleanly...')
  healthServer.close()
  client.destroy()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
process.on('unhandledRejection', err => console.error('Unhandled rejection:', err))

client.login(DISCORD_TOKEN)
