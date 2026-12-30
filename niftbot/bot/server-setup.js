// Server onboarding, dedicated #yt-* / #tiktok-* analytics channels,
// Uploaded Videos threads with Edit/Delete controls, and renaming the main channel to "chat".
// Pure Discord Components V2 (ContainerBuilder, SectionBuilder, ThumbnailBuilder, SeparatorBuilder).
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ContainerBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SectionBuilder,
  SeparatorBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
} from 'discord.js'
import { db, save, guildState } from './store.js'
import * as youtube from './youtube.js'
import * as tiktok from './tiktok.js'
import { STYLES } from './styles.js'
import { getActiveSeries } from './series.js'
import { topStyleForChannel } from './optimizer.js'

const platforms = { youtube, tiktok }
const fmt = n => Number(n || 0).toLocaleString('en-US')
const clean = s => String(s || '').replace(/[*_`~|<>@#]/g, '')
const slug = s =>
  String(s || 'channel')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'channel'

const td = s => new TextDisplayBuilder().setContent(String(s).slice(0, 3900))
const sep = () => new SeparatorBuilder()
const v2 = container => ({ components: [container], flags: MessageFlags.IsComponentsV2 })

export function mainChannelOf(guild) {
  if (guild.systemChannel?.isTextBased() && guild.systemChannel.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.SendMessages)) {
    return guild.systemChannel
  }
  return guild.channels.cache.find(
    ch =>
      ch.type === ChannelType.GuildText &&
      ch.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.SendMessages)
  )
}

// Sent automatically when the bot is added to a server (pure Components V2)
export async function onGuildJoin(guild, client) {
  const ch = mainChannelOf(guild)
  if (!ch) return console.warn(`Joined ${guild.name} but no writable text channel found.`)
  const gs = guildState(guild.id)
  gs.mainChannelId = ch.id
  gs.step = 'awaiting_channel'
  gs.updatedAt = Date.now()
  save()

  const botName = client.user?.username || 'StudioBot'
  const c = new ContainerBuilder()
    .setAccentColor(0x5865f2)
    .addTextDisplayComponents(
      td(`## Hi, Im **${clean(botName)}** let's start working.\nFirst add your channels or link them here and let me authorize and connect to them.`)
    )
    .addSeparatorComponents(sep())
    .addTextDisplayComponents(
      td(
        `**Setup Checklist**\n` +
        `1. Link your YouTube or TikTok channel & confirm it\n` +
        `2. Pick a viral video style with live previews\n` +
        `3. Choose whether I run the channel automatically (**Yes / No**)\n` +
        `4. I'll create your analytics hub, **Uploaded Videos** thread, and rename this channel to **#chat**`
      )
    )
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('onb:add:youtube').setLabel('Link YouTube Channel').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('onb:add:tiktok').setLabel('Link TikTok Channel').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('panel').setLabel('Open Dashboard').setStyle(ButtonStyle.Secondary)
      )
    )

  await ch.send(v2(c))
}

export function buildChannelCard(c, info = null) {
  const isYT = c.platform === 'youtube'
  const stats = info || c.stats || {}
  const connected = !!platforms[c.platform]?.token(c)
  const styleNames = (c.styles || []).map(k => STYLES[k]?.name || k).join(', ') || 'None'
  const activeSeries = getActiveSeries(c.id)
  const topStyle = topStyleForChannel(c.id)
  const crossNames = (c.crossPostTo || []).map(id => db.channels.find(x => x.id === id)?.name).filter(Boolean).join(', ')

  const headerText =
    `## ${isYT ? 'YouTube' : 'TikTok'} • ${clean(stats.name || c.name)}\n` +
    (stats.handle ? `Handle: **${clean(stats.handle)}** • ` : `Slot **${c.slot}** • `) +
    (connected ? 'Authorized' : 'Manual upload (add OAuth token in `.env`)')

  const container = new ContainerBuilder().setAccentColor(isYT ? 0xff0000 : 0x00f2ea)

  if (stats.avatar) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(td(headerText))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(stats.avatar))
    )
  } else {
    container.addTextDisplayComponents(td(headerText))
  }

  container
    .addSeparatorComponents(sep())
    .addTextDisplayComponents(
      td(
        `**${isYT ? 'Subscribers' : 'Followers'}:** ${fmt(stats.subscribers)}  •  ` +
        `**${isYT ? 'Total Views' : 'Total Likes'}:** ${fmt(stats.views)}  •  ` +
        `**Videos:** ${fmt(stats.videoCount)}\n` +
        `**Mode:** ${c.mode === 'auto' ? 'Automatic' : 'Manual'}  •  ` +
        `**Length:** ${c.seconds || 40}s  •  **Schedule:** ${c.perDay || 1}/day\n` +
        `**Active Series:** ${activeSeries ? `${clean(activeSeries.title)} (Part ${activeSeries.currentPart}/${activeSeries.totalParts})` : 'None (fresh story)'}\n` +
        `**Top Style:** ${topStyle ? STYLES[topStyle.style]?.name || topStyle.style : 'Gathering data'}\n` +
        `**Styles:** ${styleNames.slice(0, 400)}` +
        (crossNames ? `\n**Cross-post to:** ${clean(crossNames)}` : '')
      )
    )
    .addTextDisplayComponents(td(`-# Channel ID: \`${c.id}\` • Updated <t:${Math.floor(Date.now() / 1000)}:R>`))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`dash:refresh:${c.id}`).setLabel('Refresh Analytics').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`dash:create:${c.id}`).setLabel('Make Video').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`mode:${c.id}`).setLabel(c.mode === 'auto' ? 'Auto: ON' : 'Auto: OFF').setStyle(c.mode === 'auto' ? ButtonStyle.Success : ButtonStyle.Secondary)
      )
    )

  return v2(container)
}

export function buildVideoCard(v, c) {
  const isYT = c.platform === 'youtube'
  const vid = String(v.videoId || v.id)
  const link = v.url?.startsWith('http') ? `[Watch on ${isYT ? 'YouTube' : 'TikTok'}](${v.url})` : (v.url || 'Draft / Ready to post')

  const container = new ContainerBuilder()
    .setAccentColor(isYT ? 0xff4444 : 0x25f4ee)
    .addTextDisplayComponents(
      td(
        `### ${clean(v.title || 'Untitled Video')}\n${link}\n` +
        `**Views:** ${fmt(v.views)}  •  **Likes:** ${fmt(v.likes)}  •  **Comments:** ${fmt(v.comments)}  •  **Privacy:** \`${v.privacy || 'private'}\`\n` +
        `-# Video ID: \`${vid}\` • Uploaded <t:${Math.floor((v.uploadedAt || Date.now()) / 1000)}:R>`
      )
    )
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`vedit:${c.id}:${vid}`)
          .setLabel('Edit')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(c.platform !== 'youtube' || !v.videoId),
        new ButtonBuilder()
          .setCustomId(`vdel:${c.id}:${vid}`)
          .setLabel('Delete')
          .setStyle(ButtonStyle.Danger)
          .setDisabled(c.platform !== 'youtube' || !v.videoId)
      )
    )

  return v2(container)
}

// Creates #yt-<name> / #tiktok-<name>, posts live Components V2 analytics card, starts "Uploaded Videos" thread, and renames main channel to "chat"
export async function setupChannelWorkspace(guild, c) {
  if (!guild) return { error: 'No guild found' }
  const me = guild.members.me
  if (!me?.permissions.has(PermissionFlagsBits.ManageChannels)) {
    return { error: 'Bot needs the Manage Channels permission to create channel dashboards and rename #chat.' }
  }

  let info = null
  if (platforms[c.platform]?.token(c)) {
    info = await platforms[c.platform].getChannelInfo(c).catch(() => null)
    if (info) {
      c.stats = info
      if (info.name) c.name = info.name.slice(0, 60)
    }
  }

  const prefix = c.platform === 'youtube' ? 'yt' : 'tiktok'
  const chName = `${prefix}-${slug(c.name)}`
  let discordCh = c.discordChannelId ? guild.channels.cache.get(c.discordChannelId) : null
  if (!discordCh) {
    discordCh = await guild.channels.create({
      name: chName,
      type: ChannelType.GuildText,
      topic: `${c.platform === 'youtube' ? 'YouTube' : 'TikTok'} Analytics & Video Hub for ${c.name}`,
    })
    c.discordChannelId = discordCh.id
  }

  const msg = await discordCh.send(buildChannelCard(c, info))
  c.analyticsMessageId = msg.id

  let thread = c.videosThreadId ? guild.channels.cache.get(c.videosThreadId) : null
  if (!thread) {
    thread = await msg.startThread({
      name: `Uploaded Videos • ${c.name}`.slice(0, 95),
      autoArchiveDuration: 10080,
    })
    c.videosThreadId = thread.id
  }

  await syncVideosThread(thread, c)

  const gs = guildState(guild.id)
  const mainCh = (gs.mainChannelId && guild.channels.cache.get(gs.mainChannelId)) || mainChannelOf(guild)
  if (mainCh && mainCh.id !== discordCh.id && mainCh.name !== 'chat') {
    await mainCh.setName('chat', 'Studio bot AI agent chat channel').catch(e => console.warn('Could not rename main channel:', e.message))
    gs.chatChannelId = mainCh.id
  } else if (mainCh) {
    gs.chatChannelId = mainCh.id
  }
  gs.onboarded = true
  gs.step = 'ready'
  gs.updatedAt = Date.now()
  c.guildId = guild.id
  save()

  return { channel: discordCh, thread }
}

export async function syncVideosThread(thread, c) {
  let videos = []
  if (platforms[c.platform]?.token(c)) {
    videos = await platforms[c.platform].listVideos(c, 10).catch(() => [])
  }
  const local = db.videos.filter(v => v.channelId === c.id)
  const merged = videos.length ? videos : local

  if (!merged.length) {
    if (!c.emptyThreadNoted) {
      await thread.send(v2(new ContainerBuilder().setAccentColor(0x5865f2).addTextDisplayComponents(td('No uploaded videos yet. Published videos will appear here automatically with live analytics and **Edit / Delete** controls.')))).catch(() => {})
      c.emptyThreadNoted = true
      save()
    }
    return
  }

  const synced = new Set(c.syncedVideoIds || [])
  const fresh = merged.filter(v => !synced.has(String(v.videoId || v.id)))
  if (!fresh.length) return
  for (const v of fresh.slice(0, 10)) {
    const sent = await thread.send(buildVideoCard(v, c)).catch(() => null)
    if (sent) synced.add(String(v.videoId || v.id))
  }
  c.syncedVideoIds = [...synced].slice(-200)
  save()
}

export async function refreshChannelDashboard(client, c) {
  if (!c?.guildId || !c?.discordChannelId) return null
  const guild = await client.guilds.fetch(c.guildId).catch(() => null)
  if (!guild) return null
  let info = null
  if (platforms[c.platform]?.token(c)) {
    info = await platforms[c.platform].getChannelInfo(c).catch(() => null)
    if (info) {
      c.stats = info
      save()
    }
  }
  const ch = await guild.channels.fetch(c.discordChannelId).catch(() => null)
  if (!ch?.isTextBased()) return null
  if (c.analyticsMessageId) {
    const msg = await ch.messages.fetch(c.analyticsMessageId).catch(() => null)
    if (msg) await msg.edit(buildChannelCard(c, info)).catch(() => {})
  }
  if (c.videosThreadId) {
    const thread = await guild.channels.fetch(c.videosThreadId).catch(() => null)
    if (thread?.isThread()) await syncVideosThread(thread, c)
  }
  return info
}
