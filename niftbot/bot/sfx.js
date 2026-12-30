// Automatic Sound Effect (SFX) Cue Detector & FFmpeg Overlay Planner.
// Reads story directions (`fx=`, `do=`, `mood=`), estimates exact line timestamps,
// and builds FFmpeg `adelay` + `amix` filter arguments to layer SFX over BGM & narration.
import fs from 'node:fs'
import path from 'node:path'

export const SFX_DIR = () => process.env.SFX_DIR || path.join(import.meta.dirname, 'assets', 'sfx')
const AUDIO_EXT = /\.(wav|mp3|ogg|m4a)$/i

// Maps story tags to friendly SFX names (drop matching files like impact.mp3 or boom.wav in bot/assets/sfx/)
const CUE_MAP = {
  impact: ['impact', 'boom', 'hit'],
  slash: ['slash', 'whoosh', 'sword'],
  drop: ['drop', 'bass', 'vine'],
  versus: ['versus', 'boom', 'gong'],
  lightning: ['thunder', 'lightning', 'zap'],
  portal: ['portal', 'warp', 'whoosh'],
  party: ['party', 'cheer', 'pop'],
  confetti: ['confetti', 'pop', 'cheer'],
  shock: ['shock', 'vine', 'gasp'],
  surprised: ['pop', 'ding', 'whoosh'],
  dance: ['groove', 'beat', 'pop'],
  backflip: ['whoosh', 'flip', 'swish'],
  laugh: ['laugh', 'giggle', 'comedy'],
  money: ['cash', 'coin', 'ching'],
}

// Estimates line start times (in seconds) and rescales them to match real rendered video duration.
export function estimateLineTimes(story = '', actualSeconds = null) {
  const body = story.includes('---') ? story.split(/^---\s*$/m).slice(1).join('\n') : story
  const lines = body.split('\n').map(l => l.trim()).filter(l => l && !/^character\s*:/i.test(l))
  const starts = []
  let t = 0
  for (const line of lines) {
    starts.push(t)
    const dir = line.match(/^\[([^\]]*)\]/)?.[1] || ''
    const hold = Number(dir.match(/\bhold=([\d.]+)/)?.[1] || 0)
    const spoken = line.replace(/^\[[^\]]*\]\s*/, '').trim()
    const words = spoken ? spoken.split(/\s+/).length : 0
    // ~3.8 words/sec matches viral Shorts narration pace (laSenu/roblox-in-this-town)
    t += Math.max(hold || 0, words ? Math.max(0.8, words / 3.8) : 1.0)
  }
  const scale = actualSeconds && t > 0 ? actualSeconds / t : 1
  return lines.map((line, i) => ({ line, timeSec: +(starts[i] * scale).toFixed(2) }))
}

export function resolveSfxFile(candidates = []) {
  const dir = SFX_DIR()
  if (!fs.existsSync(dir)) return null
  const files = fs.readdirSync(dir).filter(f => AUDIO_EXT.test(f))
  for (const name of candidates) {
    const hit = files.find(f => f.toLowerCase().includes(name.toLowerCase()))
    if (hit) return path.join(dir, hit)
  }
  return null
}

// Detects cues across the story and returns matched SFX events with exact timestamps.
export function planSfx(story = '', actualSeconds = null, maxEvents = 10) {
  const timeline = estimateLineTimes(story, actualSeconds)
  const events = []
  for (let i = 0; i < timeline.length; i++) {
    const { line, timeSec } = timeline[i]
    const dir = line.match(/^\[([^\]]*)\]/)?.[1] || ''
    if (!dir) continue
    let picked = null
    for (const part of dir.split(/\s+/)) {
      const [k, v] = part.split('=')
      if (!v) continue
      for (const token of v.split(',')) {
        const key = token.split(/[:@]/)[0].toLowerCase()
        if (CUE_MAP[key]) {
          picked = { trigger: `${k}=${key}`, candidates: CUE_MAP[key] }
          break
        }
      }
      if (picked) break
    }
    if (picked) {
      const file = resolveSfxFile(picked.candidates)
      events.push({ lineIndex: i, timeSec, trigger: picked.trigger, candidates: picked.candidates, file })
    }
  }
  // Prefer matched files on disk and cap count to keep FFmpeg fast & clean
  const matched = events.filter(e => e.file).slice(0, maxEvents)
  return actualSeconds !== null ? matched : events
}

// Builds FFmpeg inputs & filter snippet for layering timestamped SFX clips using adelay.
export function buildSfxMix(sfxEvents = [], startInputIndex = 1, sfxVolume = +process.env.SFX_VOLUME || 0.42) {
  const active = sfxEvents.filter(e => e.file && fs.existsSync(e.file))
  if (!active.length) return { inputs: [], filterParts: [], labels: [] }
  const vol = Math.min(0.85, Math.max(0.08, sfxVolume)).toFixed(2)
  const inputs = []
  const filterParts = []
  const labels = []
  active.forEach((e, i) => {
    const idx = startInputIndex + i
    const ms = Math.max(0, Math.round(e.timeSec * 1000))
    const label = `sfx${i}`
    inputs.push('-i', e.file)
    // Trim each SFX to max 2.5s so a long audio file doesn't drown the story
    filterParts.push(`[${idx}:a]atrim=0:2.5,asetpts=PTS-STARTPTS,volume=${vol},adelay=${ms}|${ms}[${label}]`)
    labels.push(`[${label}]`)
  })
  return { inputs, filterParts, labels }
}
