// Every screen is a Discord Components V2 container. Button ids are "screen:argument:argument".
import crypto from 'node:crypto'
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MessageFlags,
  ModalBuilder,
  SectionBuilder,
  SeparatorBuilder,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
  TextInputBuilder,
  TextInputStyle,
  ThumbnailBuilder,
} from 'discord.js'
import { db, save, guildState } from './store.js'
import * as Q from './jobs.js'
import { STYLES } from './styles.js'
import { preview } from './render.js'
import { VOICES, ELEVENLABS_VOICES } from './tts.js'
import { TZ } from './schedule.js'
import { lookupChannel } from './youtube.js'
import { setupChannelWorkspace, refreshChannelDashboard } from './server-setup.js'
import { formatSeriesStatus, resetSeries } from './series.js'
import { formatLeaderboard } from './optimizer.js'
import { findCachedPreview, getOrMakeStylePreview } from './previews.js'

const text = s => new TextDisplayBuilder().setContent(s.slice(0, 3900))
const line = () => new SeparatorBuilder()
const button = (id, label, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style)
const row = (...x) => new ActionRowBuilder().addComponents(...x)
const select = (id, placeholder, options, many = 1, least = 1) =>
  row(new StringSelectMenuBuilder().setCustomId(id).setPlaceholder(placeholder).setMinValues(least).setMaxValues(Math.min(many, options.length)).addOptions(options))
const clean = s => String(s).replace(/[*_`~|<>@#]/g, '')

export function screen(parts, accent = 0x5865f2) {
  const c = new ContainerBuilder().setAccentColor(accent)
  for (const p of parts) {
    if (typeof p === 'string') c.addTextDisplayComponents(text(p))
    else if (p instanceof SeparatorBuilder) c.addSeparatorComponents(p)
    else if (p instanceof MediaGalleryBuilder) c.addMediaGalleryComponents(p)
    else if (p instanceof SectionBuilder) c.addSectionComponents(p)
    else c.addActionRowComponents(p)
  }
  return { components: [c], flags: MessageFlags.IsComponentsV2 }
}

const platform = c => (c.platform === 'youtube' ? 'YouTube' : 'TikTok')
const names = ids => ids.map(id => clean(Q.channel(id)?.name || '?')).join(', ')
const active = () => db.jobs.filter(j => ['queued', 'writing', 'rendering', 'publishing'].includes(j.status))
const stamp = ms => `<t:${Math.floor(ms / 1000)}:R>`
const styleOptions = (group, chosen) => Object.entries(STYLES).filter(([, s]) => s.group === group).map(([value, s]) => ({ label: s.name, value, default: chosen.includes(value) }))
const groupOptions = chosen => [...new Set(Object.values(STYLES).map(s => s.group))].map(g => ({ label: g, value: g, default: g === chosen }))
const shown = new Map()
export const CYCLES = { captions: ['pop', 'word', 'karaoke', 'box', 'none'], privacy: ['private', 'unlisted', 'public'], quality: ['standard', 'high'] }

export function panel() {
  const connected = db.channels.map(c => `• ${clean(c.name)} (${platform(c)}${Q.connected(c) ? '' : ', post by hand'})`)
  const waiting = db.jobs.filter(j => j.status === 'approval')
  const next = db.channels.filter(c => c.mode === 'auto').map(c => `• ${clean(c.name)} ${c.next > Date.now() ? stamp(c.next) : 'at the next open hour'}`)
  return screen([
    `## Studio\n**Channels**\n${connected.join('\n') || 'None yet'}`,
    line(),
    `**Automation** ${db.paused ? 'Paused' : 'Running'}\n**Active jobs** ${active().length}\n**Waiting for approval** ${waiting.length}\n**Next videos**\n${next.join('\n') || 'No automatic channels'}`,
    row(button('create', 'Create', ButtonStyle.Primary), button('channels', 'Channels'), button('jobs', 'Jobs'), button('leaderboard', 'Leaderboard'), button('pause', db.paused ? 'Resume' : 'Pause')),
  ])
}

function channels() {
  const parts = ['## Channels']
  if (db.channels.length) parts.push(select('pick', 'Open a channel', db.channels.map(c => ({ label: `${c.name} (${platform(c)})`, value: c.id }))))
  parts.push(row(button('new:youtube', 'Add YouTube'), button('new:tiktok', 'Add TikTok'), button('panel', 'Back')))
  return screen(parts)
}

function settings(c) {
  const g = shown.get(c.id) || STYLES[c.styles[0]]?.group || 'Anything'
  const cycle = k => button(`cycle:${c.id}:${k}`, `${k[0].toUpperCase() + k.slice(1)}: ${c[k] || CYCLES[k][0]}`)
  const publish = Number.isInteger(c.publishHour) ? `scheduled for ${c.publishHour}:00` : 'right away'
  const others = db.channels.filter(x => x.id !== c.id)
  const crossNames = (c.crossPostTo || []).map(id => Q.channel(id)?.name).filter(Boolean).join(', ') || 'None'
  const rows = [
    `## ${clean(c.name)}\n${platform(c)}, slot ${c.slot}: ${Q.connected(c) ? 'connected' : 'not connected, videos are posted by hand'}\n${c.seconds} s, ${c.perDay} a day, ${c.window[0]}:00 to ${c.window[1]}:00 (${TZ})\nAudience: ${clean(c.audience) || 'general'}\nLanguage: ${clean(c.language || 'English')}. Narrator: ${clean(c.narrator || 'ElevenLabs default')}. Publishing: ${publish}\nAutomatic styles: ${c.styles.map(k => STYLES[k]?.name).filter(Boolean).join(', ').slice(0, 600) || 'none'}\nCross-post to: ${clean(crossNames)}\n**Series Memory:** ${formatSeriesStatus(c.id)}`,
    select(`sgroup:${c.id}`, 'Style family', groupOptions(g)),
    select(`styles:${c.id}`, `${g}: styles for automatic videos`, styleOptions(g, c.styles), 25, 0),
  ]
  if (others.length) {
    rows.push(select(`cross:${c.id}`, 'Cross-post rendered videos to (render once!)', others.map(x => ({
      label: `${x.name} (${platform(x)})`,
      value: x.id,
      default: (c.crossPostTo || []).includes(x.id),
    })), Math.min(25, others.length), 0))
  }
  rows.push(
    row(button(`mode:${c.id}`, `Mode: ${c.mode}`), button(`approval:${c.id}`, `Approval: ${c.approval ? 'on' : 'off'}`), button(`edit:${c.id}`, 'Edit details'), button(`more:${c.id}`, 'Language and time')),
    row(cycle('captions'), cycle('privacy'), cycle('quality')),
    row(button(`dash:setup:${c.id}`, 'Create Discord Hub', ButtonStyle.Primary), button(`resetseries:${c.id}`, 'Reset Series'), button(`remove:${c.id}`, 'Remove', ButtonStyle.Danger), button('channels', 'Back')),
  )
  return screen(rows)
}

const drafts = new Map()
const draft = user => drafts.get(user) || drafts.set(user, { channels: [], group: 'Anything', style: 'anything3d' }).get(user)
function create(user) {
  const d = draft(user)
  if (!db.channels.length) return screen(['## Create\nAdd a channel first.', row(button('channels', 'Channels'))])
  return screen([
    '## Create',
    select('dch', 'Where should it go?', db.channels.map(c => ({ label: `${c.name} (${platform(c)})`, value: c.id, default: d.channels.includes(c.id) })), 20),
    select('dgroup', 'Style family', groupOptions(d.group)),
    select('dstyle', 'Style', styleOptions(d.group, [d.style])),
    row(button('idea', 'Write idea and start', ButtonStyle.Primary), button('panel', 'Back')),
  ])
}

const help = () => screen([
  '## Help\n`/create` picks channels and a style, then asks for an idea. Leave it empty and the AI invents one, or paste a finished story with a `---` line.\n`/panel` shows channels, jobs and schedules.\nIn **#chat**, @mention me like an AI assistant to make videos, research trends, check analytics, or switch auto mode!',
])

function jobsScreen() {
  const list = db.jobs.slice(-8).reverse()
  const parts = ['## Jobs\n' + (list.map(j => `\`${j.id}\` ${clean(j.title || STYLES[j.style]?.name)}: **${j.status}**${j.status === 'rendering' ? ` ${j.progress}%` : ''}${j.error && j.status === 'failed' ? `\n-# ${clean(j.error)}` : ''}`).join('\n') || 'Nothing yet')]
  const open = db.jobs.filter(j => ['queued', 'writing', 'rendering'].includes(j.status)).slice(0, 25)
  if (open.length) parts.push(select('cancel', 'Cancel a job', open.map(j => ({ label: `${j.id} ${j.title || j.style}`.slice(0, 100), value: j.id }))))
  const waiting = db.jobs.filter(j => j.status === 'approval').slice(0, 25)
  if (waiting.length) parts.push(select('show', 'Show a video waiting for approval', waiting.map(j => ({ label: `${j.id} ${j.title}`.slice(0, 100), value: j.id }))))
  parts.push(row(button('jobs', 'Refresh'), button('panel', 'Back')))
  return screen(parts)
}

function stylePreviewScreen(channelId, group, styleKey) {
  const s = STYLES[styleKey] || STYLES.town
  const isAura = s.group === 'Aura Reel'
  const sampleHook = isAura
    ? '*"In this town, nobody wakes the sleepy guard... except him."*'
    : s.group === 'Stickman'
      ? '*"He only brought three items to survive the night."*'
      : '*"In this town, nobody is allowed to look up after midnight... except me."*'
  const previewPath = findCachedPreview(styleKey)
  const parts = [
    `## Select a video style for this channel.\n### Preview: **${s.name}** (${s.group})`,
    line(),
  ]
  const files = []
  if (previewPath) {
    const fileName = `preview-${styleKey}${previewPath.slice(previewPath.lastIndexOf('.'))}`
    parts.push(new MediaGalleryBuilder().addItems({ media: { url: `attachment://${fileName}` } }))
    files.push(new AttachmentBuilder(previewPath, { name: fileName }))
  }
  parts.push(
    `**Creative Brief:** ${s.brief}\n**Look:** \`${s.look || 'Roblox 3D'}\`  •  **Voice:** \`${s.voice}\`  •  **Music:** \`${s.music}\`  •  **Captions:** \`${s.captions || 'pop'}\`\n**Sample Hook:** ${sampleHook}`,
    select(`onbgroup:${channelId}`, 'Browse style family', groupOptions(group)),
    select(`onbstyle:${channelId}`, 'Pick a style to preview', styleOptions(group, [styleKey])),
    row(button(`onbconfirmstyle:${channelId}:${styleKey}`, `Confirm "${s.name}"`, ButtonStyle.Success), button('panel', 'Cancel')),
  )
  return { ...screen(parts, isAura ? 0xff4757 : 0x5865f2), ...(files.length ? { files } : {}) }
}

export function autoQuestionScreen(channelId) {
  return screen([
    `## Do you want me to fully take care of this channel? (you can change this later)\n` +
    `If you choose **Yes**, I will automatically:\n` +
    `• Research viral trends & brainstorm fresh ideas\n` +
    `• Write scripts using the viral storytelling rules\n` +
    `• Render high-FPS videos with ElevenLabs voice & background music\n` +
    `• Generate titles/hashtags & upload/post on schedule\n\n` +
    `You can also just reply **Yes** or **No** in this channel!`,
    row(
      button(`onbauto:${channelId}:yes`, 'Yes — Full Auto Mode', ButtonStyle.Success),
      button(`onbauto:${channelId}:no`, 'No — Manual Mode', ButtonStyle.Secondary)
    ),
  ])
}

export async function result(j) {
  const head = `## ${clean(j.title || 'Video')}\nFor ${names(j.channels)}`
  if (j.status === 'failed' && !j.seconds) return screen([`${head}\nFailed: ${clean(j.error)}`])
  const name = `${j.id}.mp4`
  const parts = [head, new MediaGalleryBuilder().addItems({ media: { url: `attachment://${name}` } })]
  const files = [new AttachmentBuilder(await preview(j.file, j.seconds), { name })]
  if (j.thumb) {
    parts[1].addItems({ media: { url: `attachment://${j.id}.jpg` } })
    files.push(new AttachmentBuilder(j.thumb, { name: `${j.id}.jpg` }))
  }
  if (j.results) parts.push(Object.entries(j.results).map(([id, r]) => `${names([id])}: ${r.ok ? r.text : 'failed, ' + clean(r.text)}`).join('\n'))
  if (j.noBgmFile) parts.push(`-# Clean TikTok version (no BGM) saved locally: \`${j.noBgmFile.split(/[\\/]/).pop()}\``)
  if (j.uploadMeta?.pinnedComment) parts.push(`-# Auto-comment CTA: *${clean(j.uploadMeta.pinnedComment)}*`)
  if (j.status === 'approval') parts.push(row(button(`ok:${j.id}`, 'Approve', ButtonStyle.Success), button(`no:${j.id}`, 'Reject', ButtonStyle.Danger), button(`again:${j.id}`, 'Make another')))
  return { ...screen(parts), files }
}

const input = (id, label, value, long = false, required = false) => {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(long ? TextInputStyle.Paragraph : TextInputStyle.Short).setRequired(required)
  if (value) t.setValue(String(value))
  return row(t)
}
const modal = (id, title, ...inputs) => new ModalBuilder().setCustomId(id).setTitle(title).addComponents(...inputs)

const freeSlot = p => Array.from({ length: 10 }, (_, i) => i + 1).find(n => !db.channels.some(c => c.platform === p && c.slot === n))
const range = (s, lo, hi, d) => (Number.isFinite(+s) && String(s).trim() ? Math.min(hi, Math.max(lo, Math.round(+s))) : d)

export async function finalizeOnboardingAuto(channelId, isAuto, guild, replyFn) {
  const c = Q.channel(channelId)
  if (!c) return replyFn('Channel not found.')
  c.mode = isAuto ? 'auto' : 'manual'
  c.next = 0
  save()
  let extra = ''
  if (guild) {
    const res = await setupChannelWorkspace(guild, c).catch(e => ({ error: e.message }))
    if (res?.channel) extra = `\nCreated <#${res.channel.id}> with live analytics & your **Uploaded Videos** thread, and renamed the main channel to **#chat**!`
    else if (res?.error) extra = `\n*(Note: ${res.error})*`
  }
  return replyFn(`✅ **${clean(c.name)}** is ready in **${c.mode.toUpperCase()}** mode!${extra}\nYou can now **@mention me** in **#chat** or use \`/panel\` anytime.`)
}

export async function handle(i) {
  const allowed = (process.env.OWNER_IDS || '').split(',').map(s => s.trim()).filter(Boolean)
  const hidden = v => ({ ...v, flags: v.flags | MessageFlags.Ephemeral })
  const note = s => i.reply(hidden(screen([s])))
  if (!allowed.includes(i.user.id)) return note('You are not allowed to use this bot.')
  if (i.isChatInputCommand()) return i.reply(hidden(i.commandName === 'create' ? create(i.user.id) : i.commandName === 'help' ? help() : panel()))

  const parts = i.customId.split(':')
  const [what, a, b] = parts
  const v = i.values?.[0]

  // Onboarding: open link channel modal
  if (what === 'onb' && a === 'add') {
    const p = b === 'tiktok' ? 'tiktok' : 'youtube'
    return i.showModal(
      modal(
        `onblink:${p}`,
        `Link ${p === 'youtube' ? 'YouTube' : 'TikTok'} Channel`,
        input('name', 'Channel name or @handle / URL', '', false, true)
      )
    )
  }

  // Onboarding: preview fetched channel info with Confirm button
  if (i.isModalSubmit() && what === 'onblink') {
    const p = a === 'tiktok' ? 'tiktok' : 'youtube'
    const raw = i.fields.getTextInputValue('name').trim()
    const info = p === 'youtube' ? await lookupChannel(raw).catch(() => null) : null
    const gs = guildState(i.guildId || 'default')
    gs.pending = {
      platform: p,
      name: info?.name || raw.slice(0, 60),
      handle: info?.handle || raw,
      stats: info || null,
      group: 'Roblox 3D',
      style: 'town',
    }
    gs.step = 'confirm_channel'
    save()

    const headerText =
      `## Confirm ${p === 'youtube' ? 'YouTube' : 'TikTok'} Channel\nIs this the channel you want to connect?\n` +
      `**Name:** ${clean(gs.pending.name)}  •  **Handle:** \`${clean(gs.pending.handle)}\`` +
      (info ? `\n**Subscribers:** ${info.subscribers.toLocaleString()}  •  **Total Views:** ${info.views.toLocaleString()}  •  **Videos:** ${info.videoCount.toLocaleString()}` : '')
    const header = info?.avatar
      ? new SectionBuilder().addTextDisplayComponents(text(headerText)).setThumbnailAccessory(new ThumbnailBuilder().setURL(info.avatar))
      : headerText
    return i.reply(screen([
      header,
      line(),
      row(button('onbconfirm:yes', 'Confirm Channel', ButtonStyle.Success), button(`onb:add:${p}`, 'Try Again', ButtonStyle.Secondary)),
    ], p === 'youtube' ? 0xff0000 : 0x00f2ea))
  }

  // Onboarding: channel confirmed -> show Style picker with previews
  if (what === 'onbconfirm' && a === 'yes') {
    const gs = guildState(i.guildId || 'default')
    const pend = gs.pending
    if (!pend) return note('No pending channel found. Click Link Channel first.')
    const slot = freeSlot(pend.platform)
    if (!slot) return note('All 10 channels of this platform are in use.')
    const c = {
      id: crypto.randomUUID().slice(0, 8),
      platform: pend.platform,
      slot,
      name: pend.name,
      mode: 'manual',
      approval: true,
      styles: [pend.style || 'town'],
      seconds: 40,
      perDay: 1,
      window: [12, 22],
      audience: '',
      stats: pend.stats || null,
      guildId: i.guildId || null,
    }
    db.channels.push(c)
    gs.pending = { channelId: c.id, group: 'Roblox 3D', style: 'town' }
    gs.step = 'pick_style'
    save()
    return i.update(stylePreviewScreen(c.id, 'Roblox 3D', 'town'))
  }

  if (what === 'onbgroup') {
    const g = v || 'Roblox 3D'
    const first = styleOptions(g, [])[0]?.value || 'town'
    await getOrMakeStylePreview(first).catch(() => null)
    return i.update(stylePreviewScreen(a, g, first))
  }

  if (what === 'onbstyle') {
    const key = v || 'town'
    const g = STYLES[key]?.group || 'Roblox 3D'
    await getOrMakeStylePreview(key).catch(() => null)
    return i.update(stylePreviewScreen(a, g, key))
  }

  if (what === 'onbconfirmstyle') {
    const c = Q.channel(a)
    if (!c) return note('Channel not found.')
    c.styles = [STYLES[b] ? b : 'town']
    const gs = guildState(i.guildId || 'default')
    gs.step = 'ask_auto'
    gs.pending = { channelId: c.id }
    save()
    return i.update(autoQuestionScreen(c.id))
  }

  if (what === 'onbauto') {
    await i.deferUpdate()
    return finalizeOnboardingAuto(a, b === 'yes', i.guild, msg => i.followUp({ content: msg }))
  }

  // Dashboard workspace buttons
  if (what === 'dash') {
    const c = Q.channel(b)
    if (!c) return note('Channel not found.')
    if (a === 'setup') {
      await i.deferReply({ flags: MessageFlags.Ephemeral })
      const res = await setupChannelWorkspace(i.guild, c)
      return i.editReply({ content: res.channel ? `Created <#${res.channel.id}> and synced your videos thread!` : `Error: ${res.error}` })
    }
    if (a === 'refresh') {
      await i.deferReply({ flags: MessageFlags.Ephemeral })
      await refreshChannelDashboard(i.client, c)
      return i.editReply({ content: 'Analytics & video list refreshed!' })
    }
    if (a === 'create') {
      const d = draft(i.user.id)
      d.channels = [c.id]
      d.style = c.styles?.[0] || 'town'
      return i.showModal(modal('idea:x', `New video for ${c.name}`.slice(0, 45), input('text', 'Idea, full story, or empty', '', true), input('roblox', 'Roblox players to star, names or IDs', '')))
    }
  }

  // Video Edit / Delete controls inside Uploaded Videos thread
  if (what === 'vedit') {
    return i.showModal(
      modal(
        `veditsave:${a}:${b}`,
        'Edit YouTube Video',
        input('title', 'New Title', '', false, true),
        input('description', 'New Description', '', true, false),
        input('privacy', 'Privacy: private, unlisted, public', 'private', false, false)
      )
    )
  }

  if (i.isModalSubmit() && what === 'veditsave') {
    const c = Q.channel(a)
    if (!c) return note('Channel not found.')
    await i.deferReply({ flags: MessageFlags.Ephemeral })
    const title = i.fields.getTextInputValue('title').trim()
    const description = i.fields.getTextInputValue('description').trim()
    const privacy = i.fields.getTextInputValue('privacy').trim().toLowerCase()
    const okPrivacy = ['private', 'unlisted', 'public'].includes(privacy) ? privacy : undefined
    try {
      await Q.platforms.youtube.updateVideo(c, b, { title, description, privacy: okPrivacy })
      await refreshChannelDashboard(i.client, c)
      return i.editReply({ content: `Updated video \`${b}\` on YouTube!` })
    } catch (e) {
      return i.editReply({ content: `Failed to update: ${e.message}` })
    }
  }

  if (what === 'vdel') {
    const c = Q.channel(a)
    if (!c) return note('Channel not found.')
    await i.deferReply({ flags: MessageFlags.Ephemeral })
    try {
      await Q.platforms.youtube.deleteVideo(c, b)
      db.videos = db.videos.filter(x => !(x.channelId === c.id && x.videoId === b))
      save()
      await refreshChannelDashboard(i.client, c)
      return i.editReply({ content: `Deleted video \`${b}\` from YouTube.` })
    } catch (e) {
      return i.editReply({ content: `Failed to delete: ${e.message}` })
    }
  }

  if (i.isModalSubmit()) {
    const f = id => i.fields.getTextInputValue(id).trim()
    if (what === 'idea') {
      const d = drafts.get(i.user.id)
      const to = d?.channels.filter(Q.channel) || []
      if (!to.length) return note('Pick at least one channel first.')
      const j = Q.add({ channels: to, style: d.style, idea: f('text'), roblox: f('roblox'), replyTo: i.channelId })
      return note(`Job \`${j.id}\` started. The video is posted in this channel when it is ready.`)
    }
    let c = Q.channel(a)
    if (what === 'new') {
      const slot = freeSlot(a)
      if (!slot) return note('All 10 channels of this platform are in use.')
      c = { id: crypto.randomUUID().slice(0, 8), platform: a, slot, mode: 'manual', approval: true, styles: ['anything3d'], seconds: 40, perDay: 1, window: [12, 22], audience: '' }
      db.channels.push(c)
    }
    if (!c) return note('That channel is gone.')
    // Fixed bug: "more" modal does not have a "name" input field
    if (what === 'new' || what === 'edit') c.name = f('name').slice(0, 60)
    if (what === 'edit') {
      c.audience = f('audience').slice(0, 200)
      c.seconds = range(f('seconds'), 20, 90, c.seconds)
      c.perDay = range(f('perDay'), 1, 6, c.perDay)
      const [s, e] = f('window').split('-')
      const from = range(s, 0, 23, c.window[0])
      c.window = [from, range(e, from + 1, 24, Math.max(from + 1, c.window[1]))]
      c.next = 0
    }
    if (what === 'more') {
      c.language = f('language').slice(0, 40)
      const rawNarr = f('narrator')
      const elMatch = Object.keys(ELEVENLABS_VOICES).find(x => x.toLowerCase() === rawNarr.toLowerCase())
      const gemMatch = VOICES.find(x => x.toLowerCase() === rawNarr.toLowerCase())
      if (rawNarr && !elMatch && !gemMatch && !/^[A-Za-z0-9]{15,40}$/.test(rawNarr)) {
        return note(`Unknown narrator. Use an ElevenLabs name (${Object.keys(ELEVENLABS_VOICES).join(', ')}), a voice ID, or a Gemini voice (${VOICES.join(', ')}).`)
      }
      c.narrator = elMatch || gemMatch || rawNarr || ''
      c.publishHour = range(f('hour'), 0, 23, null)
    }
    save()
    return i.reply(hidden(settings(c)))
  }

  const c = Q.channel(a)
  if (what === 'new') return i.showModal(modal(`new:${a}`, 'Add channel', input('name', 'Channel name', '', false, true)))
  if (what === 'edit' && c) return i.showModal(modal(`edit:${a}`, 'Channel details', input('name', 'Name', c.name, false, true), input('audience', 'Audience and topics', c.audience), input('seconds', 'Video length, 20 to 90 seconds', c.seconds), input('perDay', 'Videos a day, 1 to 6', c.perDay), input('window', 'Hours, for example 12-22', c.window.join('-'))))
  if (what === 'more' && c) return i.showModal(modal(`more:${a}`, 'Language and publishing', input('language', 'Language, for example Arabic', c.language), input('narrator', 'ElevenLabs/Gemini voice or ID', c.narrator), input('hour', 'YouTube publish hour 0-23, empty = now', Number.isInteger(c.publishHour) ? String(c.publishHour) : '')))
  if (what === 'idea') return i.showModal(modal('idea:x', 'Your idea', input('text', 'Idea, full story, or empty', '', true), input('roblox', 'Roblox players to star, names or IDs', '')))
  if (what === 'dch' || what === 'dstyle' || what === 'dgroup') {
    const d = draft(i.user.id)
    if (what === 'dch') d.channels = i.values
    else if (what === 'dstyle') d.style = v
    else {
      d.group = v
      d.style = styleOptions(v, [])[0].value
      return i.update(create(i.user.id))
    }
    return i.deferUpdate()
  }
  if (['ok', 'no', 'again'].includes(what)) {
    const j = Q.job(a)
    if (!j) return note('That job is gone.')
    if (what === 'again') {
      Q.add({ channels: j.channels, style: j.style, roblox: j.roblox, idea: /^---\s*$/m.test(j.idea) ? '' : j.idea, replyTo: i.channelId })
      return note('Making another one.')
    }
    if (j.status !== 'approval') return note(`This video is already ${j.status}.`)
    if (what === 'no') {
      Q.cancel(a)
      return note('Rejected. Nothing was posted.')
    }
    const sent = Q.publish(j)
    await note('Approved. Publishing now.')
    return sent
  }
  if (what === 'show') {
    const target = Q.job(v)
    if (!target) return note('That job is no longer available.')
    await i.deferReply({ flags: MessageFlags.Ephemeral })
    const view = await result(target)
    return i.editReply(view)
  }
  if (what === 'pause') { db.paused = !db.paused; save() }
  if (what === 'cancel') Q.cancel(v)
  if (c && what === 'mode') { c.mode = c.mode === 'auto' ? 'manual' : 'auto'; c.next = 0; save() }
  if (c && what === 'approval') { c.approval = !c.approval; save() }
  if (c && what === 'sgroup') shown.set(c.id, v)
  if (c && what === 'styles') {
    const g = shown.get(c.id) || STYLES[c.styles[0]]?.group || 'Anything'
    c.styles = [...c.styles.filter(k => STYLES[k] && STYLES[k].group !== g), ...i.values]
    shown.set(c.id, g)
    save()
  }
  if (c && what === 'cross') {
    c.crossPostTo = (i.values || []).filter(id => id !== c.id && Q.channel(id))
    save()
  }
  if (c && what === 'cycle') {
    const k = i.customId.split(':')[2]
    c[k] = CYCLES[k][(CYCLES[k].indexOf(c[k] || CYCLES[k][0]) + 1) % CYCLES[k].length]
    save()
  }
  if (what === 'leaderboard') return i.update(screen([`## Analytics Leaderboard\n${formatLeaderboard()}`, row(button('leaderboard', 'Refresh'), button('panel', 'Back'))]))
  if (c && what === 'resetseries') { resetSeries(c.id) }
  if (c && what === 'remove') { db.channels = db.channels.filter(x => x !== c); save(); return i.update(channels()) }
  if (what === 'pick') return i.update(settings(Q.channel(v)))
  if (c) return i.update(settings(c))
  if (what === 'channels') return i.update(channels())
  if (what === 'create') return i.update(create(i.user.id))
  if (what === 'jobs' || what === 'cancel') return i.update(jobsScreen())
  return i.update(panel())
}
