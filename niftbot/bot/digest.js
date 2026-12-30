// Scheduled automation: 6-hour analytics auto-refresh, Daily Digest in #chat, and Daily Backup snapshot.
import fs from 'node:fs'
import path from 'node:path'
import { AttachmentBuilder, ContainerBuilder, MessageFlags, SeparatorBuilder, TextDisplayBuilder } from 'discord.js'
import { db, DATA, guildState } from './store.js'
import { refreshChannelDashboard } from './server-setup.js'
import { formatLeaderboard } from './optimizer.js'
import { keyStats } from './tts.js'

const td = s => new TextDisplayBuilder().setContent(String(s).slice(0, 3900))
const sep = () => new SeparatorBuilder()
const v2 = container => ({ components: [container], flags: MessageFlags.IsComponentsV2 })

export async function refreshAllDashboards(client) {
  for (const c of db.channels) {
    if (!c.discordChannelId || !c.guildId) continue
    await refreshChannelDashboard(client, c).catch(e => console.warn(`Refresh failed for ${c.name}:`, e.message))
  }
}

export function buildDailyDigestCard() {
  const activeSeries = Object.values(db.series || {}).filter(b => b?.active)
  const failed = db.jobs.filter(j => j.status === 'failed' && Date.now() - (j.created || 0) < 864e5)
  const done = db.jobs.filter(j => j.status === 'done' && Date.now() - (j.created || 0) < 864e5)
  const keys = keyStats()

  const container = new ContainerBuilder()
    .setAccentColor(0x57f287)
    .addTextDisplayComponents(td(`## Daily Studio Digest\n<t:${Math.floor(Date.now() / 1000)}:F>`))
    .addSeparatorComponents(sep())
    .addTextDisplayComponents(
      td(
        `**Videos Published (24h):** ${done.length}  •  **Failed:** ${failed.length}\n` +
        `**Active Series:** ${activeSeries.length}  •  **Automation:** ${db.paused ? 'Paused' : 'Running'}\n` +
        `**ElevenLabs Keys:** ${keys.healthy}/${keys.total} healthy (${keys.exhausted} exhausted)`
      )
    )
    .addSeparatorComponents(sep())
    .addTextDisplayComponents(td(`**Channel Leaderboard**\n${formatLeaderboard()}`))

  if (failed.length) {
    container.addSeparatorComponents(sep()).addTextDisplayComponents(
      td(`**Recent Errors**\n${failed.slice(0, 5).map(j => `• \`${j.id}\`: ${String(j.error || 'Unknown').slice(0, 120)}`).join('\n')}`)
    )
  }
  return v2(container)
}

function findDigestChannelId() {
  for (const gs of Object.values(db.guilds || {})) {
    if (gs?.chatChannelId) return gs.chatChannelId
  }
  return process.env.DISCORD_CHANNEL_ID || null
}

export async function postDailyDigest(client) {
  const chId = findDigestChannelId()
  if (!chId) return
  const ch = await client.channels.fetch(chId).catch(() => null)
  if (ch?.isTextBased()) {
    await ch.send(buildDailyDigestCard()).catch(e => console.warn('Daily digest send failed:', e.message))
  }
}

// Sends a safe JSON snapshot of state.json (+ hash-only elevenlabs-state.json, NEVER raw API keys) to backup channel
export async function sendDailyBackup(client) {
  const chId = process.env.BACKUP_CHANNEL_ID || process.env.DISCORD_CHANNEL_ID
  if (!chId) return
  const ch = await client.channels.fetch(chId).catch(() => null)
  if (!ch?.isTextBased()) return

  const files = []
  const statePath = path.join(DATA, 'state.json')
  if (fs.existsSync(statePath)) {
    files.push(new AttachmentBuilder(statePath, { name: `niftbot-state-${new Date().toISOString().slice(0, 10)}.json` }))
  }
  const elPath = path.join(DATA, 'elevenlabs-state.json')
  if (fs.existsSync(elPath)) {
    files.push(new AttachmentBuilder(elPath, { name: `elevenlabs-key-health-${new Date().toISOString().slice(0, 10)}.json` }))
  }
  if (!files.length) return

  const c = new ContainerBuilder()
    .setAccentColor(0x5865f2)
    .addTextDisplayComponents(td(`### Daily Backup Snapshot\nSafe backup of your channels, series memory, video history, and exhausted key hashes (no raw API keys included).`))
  await ch.send({ ...v2(c), files }).catch(e => console.warn('Backup send failed:', e.message))
}
