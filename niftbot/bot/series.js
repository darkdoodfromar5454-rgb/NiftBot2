// Per-channel Series Memory & Multi-Part Story Engine.
// Tracks active series per channel so Part 1 ends on an exciting cliffhanger ("Wait for Part 2!"),
// and Part 2+ summarizes what happened last and continues seamlessly with consistent cast & clues.
import crypto from 'node:crypto'
import { db, save } from './store.js'

function bucket(channelId) {
  if (!channelId) return null
  db.series[channelId] ||= { active: null, archive: [] }
  return db.series[channelId]
}

export function getActiveSeries(channelId) {
  const b = bucket(channelId)
  return b?.active || null
}

export function listChannelSeries(channelId) {
  const b = bucket(channelId)
  if (!b) return []
  return [...(b.active ? [b.active] : []), ...(b.archive || [])].slice(0, 10)
}

export function startSeries(channelId, { title, style, totalParts = 2, premise = '', hero = '', characters = [], clues = [] }) {
  const b = bucket(channelId)
  if (!b) return null
  if (b.active) {
    b.active.status = 'completed'
    b.archive.unshift(b.active)
    b.archive = b.archive.slice(0, 25)
  }
  const parts = Math.min(6, Math.max(2, Math.round(Number(totalParts) || 2)))
  b.active = {
    id: crypto.randomUUID().slice(0, 8),
    channelId,
    title: String(title || 'Untitled Series').slice(0, 90),
    style: style || 'town',
    currentPart: 0,
    totalParts: parts,
    status: 'active',
    premise: String(premise || '').slice(0, 400),
    hero: String(hero || '').slice(0, 300),
    recap: '',
    cliffhanger: '',
    characters: Array.isArray(characters) ? characters.slice(0, 6) : [],
    clues: Array.isArray(clues) ? clues.slice(0, 8) : [],
    history: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
  save()
  return b.active
}

export function resetSeries(channelId) {
  const b = bucket(channelId)
  if (!b?.active) return null
  const old = b.active
  old.status = 'archived'
  b.archive.unshift(old)
  b.archive = b.archive.slice(0, 25)
  b.active = null
  save()
  return old
}

// Injects multi-part rules or continuation context into the Gemini story prompt
export function buildSeriesDirective(channelId, { forcedParts = null } = {}) {
  const active = getActiveSeries(channelId)
  if (active && active.currentPart < active.totalParts) {
    const nextPart = active.currentPart + 1
    const isFinal = nextPart >= active.totalParts
    return `
MULTI-PART SERIES CONTINUATION (PER-CHANNEL MEMORY):
- Series title: "${active.title}"
- This video is **Part ${nextPart} of ${active.totalParts}**${isFinal ? ' (THE FINALE!)' : ''}.
- Story Hero (keep EXACT look, object & attitude from Part 1): ${active.hero || 'same hero as previous part'}
- Story Cast (PER-STORY ONLY — do NOT reuse heroes from unrelated stories): ${active.characters.join(', ') || 'keep the same cast'}
- Planted clues to honor: ${active.clues.join('; ') || 'build on the mystery'}
- What happened last time: ${active.recap || active.premise || 'Continue from the previous episode.'}
- Last cliffhanger to resolve/escalate right away: ${active.cliffhanger || 'Pick up immediately after the hook.'}

REQUIRED FOR PART ${nextPart}:
1. Line 1 MUST quickly recap what happened last (e.g. "Last time, ..." or "In part ${active.currentPart}, ...") in under 15 words!
2. Put \`series: ${active.title}\` and \`part: ${nextPart}\` and \`parts: ${active.totalParts}\` in the header.
3. ${isFinal
      ? 'This is the FINAL part: pay off EVERY planted clue and end with a shocking twist/resolution.'
      : `Stop right at the peak exciting moment and end the VERY LAST line with: "Wait for part ${nextPart + 1}!"`}
4. Also include these header lines above \`---\`:
   hero: short description of THIS story's hero (look, outfit, signature item, attitude)
   cast: comma-separated list of this story's character names & roles
   recap: one sentence summarizing what happened in this part
   cliffhanger: one sentence describing the unresolved twist (or "finale resolved" if final)
   clues: short comma-separated list of key clues/items to remember for the next part`
  }

  const targetNote = forcedParts
    ? `You MUST make this a ${forcedParts}-part series (starting at part 1 of ${forcedParts}).`
    : `Decide automatically if this idea is best as a standalone story (1 part) OR a gripping multi-part series (2 to 4 parts). If the story has a big mystery, battle, or twist worth splitting, make it multi-part!`

  return `
SERIES & PER-STORY CAST PLANNING:
- Design a BRAND-NEW hero and cast unique to THIS story (do NOT lock one hero across unrelated stories).
- ${targetNote}
- If it is multi-part (part 1 of N, where N >= 2):
  1. Put \`series: <Series Title>\`, \`part: 1\`, \`parts: <N>\` in the header above \`---\`.
  2. Build the story until the MOST EXCITING moment, then end the VERY LAST line with: "Wait for part 2!"
  3. Include these header lines above \`---\`:
     hero: short description of THIS story's hero (look, outfit, signature item, attitude)
     cast: comma-separated list of this story's character names & roles
     recap: one sentence summarizing what happened in part 1
     cliffhanger: one sentence describing the cliffhanger right before the cut
     clues: short comma-separated list of key clues/items/names to remember for part 2
- If it is standalone (1 part), put \`parts: 1\` in the header and deliver the full ending.`
}

// Reads series metadata from a generated story and updates per-channel memory
export function commitStoryToSeries(channelId, storyMeta = {}, { style, title, jobId, characters = [] } = {}) {
  const b = bucket(channelId)
  if (!b) return null
  const parts = Math.min(6, Math.max(1, Number(storyMeta.parts) || (b.active ? b.active.totalParts : 1)))
  const part = Math.max(1, Number(storyMeta.part) || (b.active ? b.active.currentPart + 1 : 1))
  const seriesTitle = storyMeta.series || b.active?.title || title || 'Series'

  // Standalone 1-part video doesn't create an ongoing series
  if (parts <= 1 && !b.active) return null

  if (!b.active) {
    b.active = {
      id: crypto.randomUUID().slice(0, 8),
      channelId,
      title: String(seriesTitle).slice(0, 90),
      style: style || 'town',
      currentPart: 0,
      totalParts: parts,
      status: 'active',
      premise: storyMeta.recap || '',
      recap: '',
      cliffhanger: '',
      characters: [],
      clues: [],
      history: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
  }

  const s = b.active
  s.currentPart = part
  s.totalParts = Math.max(s.totalParts, parts)
  if (storyMeta.hero) s.hero = String(storyMeta.hero).slice(0, 300)
  if (storyMeta.cast) {
    const newCast = String(storyMeta.cast).split(/[,;]/).map(x => x.trim()).filter(Boolean)
    s.characters = [...new Set([...s.characters, ...newCast])].slice(0, 8)
  }
  if (storyMeta.recap) s.recap = String(storyMeta.recap).slice(0, 500)
  if (storyMeta.cliffhanger) s.cliffhanger = String(storyMeta.cliffhanger).slice(0, 300)
  if (storyMeta.clues) {
    const newClues = String(storyMeta.clues).split(/[,;]/).map(x => x.trim()).filter(Boolean)
    s.clues = [...new Set([...s.clues, ...newClues])].slice(-10)
  }
  if (characters.length) {
    s.characters = [...new Set([...s.characters, ...characters])].slice(0, 8)
  }
  s.history.push({
    part,
    title: title || `${s.title} | Part ${part}`,
    summary: storyMeta.recap || '',
    jobId: jobId || null,
    url: null,
    createdAt: Date.now(),
  })
  s.updatedAt = Date.now()

  if (s.currentPart >= s.totalParts) {
    s.status = 'completed'
    b.archive.unshift(s)
    b.archive = b.archive.slice(0, 25)
    b.active = null
    save()
    return s
  }
  save()
  return s
}

export function attachSeriesVideoUrl(channelId, jobId, url) {
  const b = bucket(channelId)
  if (!b || !jobId || !url) return
  const pools = [...(b.active ? [b.active] : []), ...(b.archive || [])]
  for (const s of pools) {
    const ep = s.history?.find(h => h.jobId === jobId)
    if (ep) {
      ep.url = url
      save()
      return
    }
  }
}

export function formatSeriesStatus(channelId) {
  const s = getActiveSeries(channelId)
  if (!s) return 'No active series (next video starts a fresh story or new series).'
  return `**${s.title}** — Part **${s.currentPart}/${s.totalParts}**\n• Last recap: ${s.recap || 'N/A'}\n• Cliffhanger: ${s.cliffhanger || 'Pending'}`
}
