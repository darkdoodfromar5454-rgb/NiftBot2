// Asks Gemini for a story in the engine's own format and only accepts what the engine can read.
// Incorporates measured viral rules from laSenu/roblox-in-this-town (hook, pacing, faces, loop, acting).
import { readStory, direct, PLACES, TIMES, ACTIONS, CAMERAS, CAST, FX, MUSIC } from '../engine/director.js'
import { STYLES } from './styles.js'
import { splitArt } from '../engine/art.js'
import { DRAW_2D, BUILD_3D } from './artguide.js'
import { buildSeriesDirective } from './series.js'

export function check(text) {
  const { lines, chars, meta } = readStory(text)
  const art = chars.art, who = [...CAST, 'spirit', ...chars.map(c => c.name)]
  const lists = { place: [...PLACES, ...Object.keys(art.places), ...Object.keys(art.sets)], time: TIMES, do: [...ACTIONS, ...Object.keys(art.moves)], cam: CAMERAS, who, says: who, fx: [...FX, 'none'] }
  for (const l of lines) {
    for (const part of (l.match(/^\[([^\]]*)\]/)?.[1] || '').split(/\s+/)) {
      const [k, v] = part.split('=')
      if (!v || !lists[k]) continue
      for (const x of v.split(',')) if (!lists[k].includes(x.split(/[:@]/)[0])) throw Error(`Unknown ${k} "${x}"`)
    }
  }
  if (lines.length > 30) throw Error('More than 30 lines')
  direct(lines, chars)
  return { meta, title: meta.title || lines[0].replace(/^\[[^\]]*\]\s*/, '').slice(0, 95) }
}

// Builds clean upload metadata (title, description, hashtags, tags) automatically
export function generateMeta(story, style, channel) {
  const { meta, lines } = readStory(story)
  const s = STYLES[style] || {}
  const firstLine = (lines[0] || '').replace(/^\[[^\]]*\]\s*/, '').trim()
  const title = String(meta.title || firstLine || s.name || 'Short Story').replace(/[<>]/g, '').slice(0, 95)
  const tagWords = [
    'shorts', 'roblox', 'storytime', 'viral',
    ...(s.group ? [s.group.toLowerCase().replace(/[^a-z0-9]/g, '')] : []),
    ...(style ? [style.toLowerCase().replace(/[^a-z0-9]/g, '')] : []),
    'animation', 'dreamcore',
  ].filter((v, i, a) => v && a.indexOf(v) === i)
  const hashtags = tagWords.slice(0, 6).map(t => `#${t}`).join(' ')
  const caption = (meta.caption || `${title} — would you break the rule? ${hashtags}`).replace(/\\n/g, '\n')
  const part = Number(meta.part || 0)
  const parts = Number(meta.parts || 0)
  const pinnedComment = part && parts > 1 && part < parts
    ? `Comment "PART ${part + 1}" if you want the next part right now! 👀`
    : `Would YOU have broken the rule? Tell me below! 👇`
  return {
    title: part && parts > 1 && !/part\s*\d+/i.test(title) ? `${title} | Part ${part}`.slice(0, 95) : title,
    caption: caption.includes('#') ? caption : `${caption}\n\n${hashtags}`,
    tags: tagWords.slice(0, 12),
    pinnedComment,
    audience: channel?.audience || '',
  }
}

const INVENT = `Invent whatever the story needs: new characters, new places and new moves. Give each a new one-word lowercase name (a to z, at most 20 letters, never a word from the lists below) and use it in who=, says=, place= or do= like any other. They are designed after you write, so describe nothing extra. At most 6 new characters, 4 new places and 6 new moves.
The words that already exist:`

export function invented(story) {
  const known = { who: [...CAST, 'spirit'], says: [...CAST, 'spirit'], place: PLACES, do: ACTIONS }, found = { cast: new Set(), places: new Set(), moves: new Set() }
  for (const [, directions] of story.matchAll(/^\[([^\]]*)\]/gm))
    for (const part of directions.split(/\s+/)) {
      const [k, v] = part.split('=')
      if (v && known[k]) for (const x of v.split(',')) if (!known[k].includes(x)) found[k === 'place' ? 'places' : k === 'do' ? 'moves' : 'cast'].add(x)
    }
  return Object.fromEntries(Object.entries(found).map(([k, v]) => [k, [...v]]))
}

async function design(key, style, story, cast) {
  const need = invented(story), flat = STYLES[style].look === 'flat'
  need.cast = need.cast.filter(n => !cast.some(c => c.name === n))
  if (!Object.values(need).some(x => x.length)) return ''
  const ask = `${flat ? DRAW_2D : BUILD_3D}

The story:
${story}

Design exactly these, with these names as keys. Characters: ${need.cast.join(', ') || 'none'}. Places: ${need.places.join(', ') || 'none'}. Moves: ${need.moves.join(', ') || 'none'}.`
  let problem = ''
  for (let tries = 0; tries < 3; tries++) {
    const json = await gemini(key, ask + (problem && `\n\nYour last answer was rejected: ${problem}. Fix it.`), { generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 60000 } }, 240000)
    try {
      const art = JSON.parse(json)
      const missing = [...need.cast.filter(n => !art.cast?.[n]?.[flat ? 'draw' : 'model']), ...need.places.filter(n => !art[flat ? 'places' : 'sets']?.[n]), ...need.moves.filter(n => !art.moves?.[n])]
      if (missing.length) throw Error(`no design for ${missing.join(', ')}`)
      const block = `\n=== art\n${JSON.stringify(art)}`
      check([story, ...cast.map(c => c.line)].join('\n') + block)
      return block
    } catch (e) {
      problem = e.message
    }
  }
  throw Error(`Gemini did not return usable art: ${problem}`)
}

export function players(text = '') {
  const taken = new Set([...CAST, 'spirit'])
  return String(text).split(/[\s,]+/).filter(x => /^\w{1,20}$/.test(x)).slice(0, 4).map((who, i) => {
    let name = who.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12)
    if (name.length < 2 || taken.has(name)) name = `player${'abcd'[i]}`
    taken.add(name)
    return { name, who, line: `character: ${name} roblox=${who}` }
  })
}

export const prompt = (style, idea, channel, cast = [], { forcedParts = null } = {}) => {
  const s = STYLES[style]
  const isAura = s.group === 'Aura Reel'
  const auraRule = isAura ? `
AURA REEL SKILL RULES (from aura-reel SKILL.md — follow STRICTLY):
- Core contrast: The hero does ALMOST NOTHING (calm, bored, 1 to 5 words max per line, no explaining powers). The WORLD answers with HUGE VFX (much bigger than the tiny move!).
- Beat structure: (1) Rule/hook at 0.0s ("In this town, you never...") -> (2) Loud, arrogant trouble breaks the rule (short shouted line in quotes) -> (3) Nice bystander gives a polite warning -> (4) Hero makes one tiny calm move -> (5) HUGE silent VFX payoff with \`hold=1.8\` or \`hold=2.2\` (NO speech over the biggest hit!) -> (6) Loud one gets small ("Sorry.") -> (7) Ending loops straight into line 1 ("And that's why...").
- Slow-motion RUSH -> FLOAT -> SNAP: Use \`fx=slow\` before the hit (on the jump, eyes opening, or tiny touch), then \`fx=flash,impact,drop\` on the contact frame with \`cam=crash\` or \`cam=wide\`.
- Colour mood shifts per act: switch \`time=\` only when the story turns (e.g. \`time=day\` -> \`time=blood\` -> \`time=night\` -> \`time=dream\`).
- Speech budget: only 25-50% of total screen time! Leave dramatic silent beats using \`hold=1.5\` to \`hold=2.2\` so the bass drop and VFX breathe.
- Give the hero a signature look/habit (one funny object, lazy attitude) and keep every camera moving (\`cam=low\` for power, \`cam=close\` for calm eyes, \`cam=wide\` for huge destruction, \`cam=spin\`/\`cam=rise\` for awe).` : ''
  const seriesRule = channel?.id ? buildSeriesDirective(channel.id, { forcedParts }) : ''
  return `Write an original ${channel?.seconds || 40} second viral vertical video story with block characters.
Style: ${s.name}. ${s.brief}
Audience: ${channel?.audience || 'general, safe for teenagers'}. Language: ${channel?.language || 'English'}. Titles, captions and everything in quotes are in that language; directions, names and keys stay in English.
Topic or idea: ${idea || 'invent a brand-new, unpredictable viral hook; do not reuse common plots'}${cast.length ? `\nThe stars are these players, use these names in who= and says=: ${cast.map(c => c.name).join(', ')}. Do not design or describe them.` : ''}
${auraRule}${seriesRule}

Viral directing rules (from top-performing Shorts):
1. Hook in the first 1.5 seconds: line 1 is under 12 words, starts mid-action or states a strange rule ("In this town, ...") on a big readable character.
2. Structure: rule or premise -> concrete example with a number -> stakes -> "and me" exception -> plant 2 small details early -> 3 escalating tries -> twist that loops smoothly back to line 1.
3. Write ALL numbers as words (e.g. "three", "eighteen thirty-one") so text-to-speech and captions stay in sync.
4. Change camera angle on every line. Use cam=close for reactions, cam=low for power/hero shots, cam=wide for reveals. Keep 1 hero + 1 to 2 partners on screen (not crowded random faces).
5. Faces carry attitude: use neutral, smug, happy, scared, sad, angry, laughing; save mood=shock and mood=surprised ONLY for turning points so reactions hit hard.
6. Use energetic acting and meme-worthy moments: do=dance, do=spin, do=backflip, do=laugh, do=shrug, do=cry, do=cheer, fx=party, fx=confetti, fx=drop, fx=slash, fx=impact, fx=versus, fx=slow.
7. Dreamcore / nostalgic eerie atmosphere works great with time=dream or time=dusk or time=night.
8. 12 to 20 punchy lines. Short simple sentences (~3.8 words/sec). Original characters only. End with a twist or question that makes people replay and comment.

Every line starts with directions in square brackets. Speech goes in "quotes" and needs says=NAME. A line without words needs hold=1.5.
${s.invent ? INVENT : 'Only these words:'}
place: ${PLACES.join(', ')}
time: ${TIMES.join(', ')}
who: ${CAST.join(', ')} (1 to 3, comma separated)
do: ${ACTIONS.join(', ')}
mood: neutral, happy, laughing, sad, angry, shock, surprised, scared, smug
fx: none, calm, drop, rain, flash, door, eye, blink, slash, impact, versus, crowd, monster, duck, dog, party, confetti, slow, lightning, portal, snow, embers, petals
cam: ${CAMERAS.join(', ')}
music: ${MUSIC.join(', ')}

Reply with the story only, in this format:
title: ...
voice: ${s.voice}
music: ${s.music}${s.look ? `\nlook: ${s.look}` : ''}${s.captions ? `\ncaptions: ${s.captions}` : ''}
caption: one punchy sentence and 4 viral hashtags
---
[place=street time=dream who=leo do=walk fx=calm cam=wide] Every night, a red door appears.`
}

function formatGeminiError(raw) {
  try {
    const parsed = JSON.parse(raw)
    if (parsed?.error?.message) return String(parsed.error.message).replace(/\s+/g, ' ').slice(0, 200)
  } catch {}
  return String(raw || '').replace(/\s+/g, ' ').slice(0, 200)
}

async function gemini(key, text, extra = {}, timeout = 35000) {
  const envModel = process.env.GEMINI_MODEL?.trim()
  const models = [...new Set([
    ...(envModel && envModel !== 'gemini-flash-latest' ? [envModel] : []),
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
    'gemini-3-flash-preview',
  ])]
  let lastErr = null
  for (const model of models) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text }] }], ...extra }),
        signal: AbortSignal.timeout(timeout),
      })
      if (r.ok) {
        return (await r.json()).candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || ''
      }
      const errText = formatGeminiError(await r.text())
      lastErr = Error(`Gemini ${r.status} (${model}): ${errText}`)
      if (![404, 429, 500, 503].includes(r.status)) break
    } catch (err) {
      lastErr = Error(`Gemini timeout/network error (${model}): ${String(err?.message || err).slice(0, 120)}`)
      continue
    }
  }
  throw lastErr || Error('Gemini request failed')
}

// What people are watching now, turned into one new idea. Web search may not be on every key, so it is optional.
export const trend = (key, style, channel) =>
  gemini(
    key,
    `Search for what is popular right now in short vertical videos like "${STYLES[style].name}" (Roblox stories, In This Town, dreamcore, memes) for this audience: ${channel?.audience || 'teenagers'}. Analyze why the top hooks work. Reply with ONE original viral story idea in two sentences. Do not copy any existing video, script or character.`,
    { tools: [{ google_search: {} }] }
  )

// Hook A/B Quality Gate: generates 3 candidate hooks and picks the strongest one before spending TTS credits
export async function pickBestHook(key, style, idea, channel) {
  const s = STYLES[style] || {}
  const ask = `For a viral vertical short video in style "${s.name}" (${s.brief}) about "${idea || 'a surprising original rule'}":
1. Write 3 DIFFERENT opening hook lines (each under 12 words, mid-action or strange rule).
2. Score each on curiosity, shock, and visual clarity.
3. Reply with ONLY the single winning hook line (no numbering, no quotes, no explanation).`
  try {
    const win = await gemini(key, ask, {}, 30000)
    return win.split('\n')[0].replace(/^["'\-\d.\s]+|["']+$/g, '').trim().slice(0, 120)
  } catch {
    return ''
  }
}

export async function write(style, idea, channel, { research = false, roblox = '', forcedParts = null } = {}) {
  const cast = players(roblox)
  if (/^---\s*$/m.test(idea || '')) {
    const [head, art] = splitArt(idea)
    const whole = [head, ...cast.map(c => c.line)].join('\n') + (art && `\n=== art\n${art}`)
    return { story: whole, ...check(whole) }
  }
  const key = process.env.GEMINI_API_KEY
  if (!key) throw Error('Set GEMINI_API_KEY, or paste a finished story with a --- line.')
  if (research && !idea) idea = await trend(key, style, channel).catch(e => (console.warn('No trend research:', e.message), ''))
  const bestHook = await pickBestHook(key, style, idea, channel)
  const ideaWithHook = bestHook ? `${idea || 'Original viral story'}\nPreferred winning opening hook: "${bestHook}"` : idea
  let problem = ''
  for (let tries = 0; tries < 3; tries++) {
    const text = await gemini(key, prompt(style, ideaWithHook, channel, cast, { forcedParts }) + (problem && `\n\nYour last answer was rejected: ${problem}. Fix it.`))
    let story = text.replace(/^\s*```\w*\s*$/gm, '').replace(/^look:.*\n/m, '').trim()
    if (STYLES[style].look) story = `look: ${STYLES[style].look}\n${story}`
    story = story.replace(/^captions:.*\n/m, '')
    if (STYLES[style].captions && !channel?.captions) story = `captions: ${STYLES[style].captions}\n${story}`
    try {
      if (cast.length) story = story.replace(/^look: *flat\n/m, '')
      const block = STYLES[style].invent ? await design(key, cast.length && STYLES[style].look === 'flat' ? 'anything3d' : style, story, cast) : ''
      story = [story, ...cast.map(c => c.line)].join('\n') + block
      return { story, ...check(story) }
    } catch (e) {
      problem = e.message
    }
  }
  throw Error(`Gemini did not return a usable story: ${problem}`)
}
