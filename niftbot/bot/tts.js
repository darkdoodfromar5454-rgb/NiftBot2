// Narration provider: ElevenLabs (primary, up to 50 rotating API keys), Gemini TTS (fallback), or built-in offline voice.
// Returns one base64 entry per spoken line as 24 kHz mono f32le PCM for the SpiritReels engine.
// When an ElevenLabs key runs out of credits (401/402/429 quota_exceeded), its SHA-256 fingerprint is marked
// exhausted in data/elevenlabs-state.json so the bot switches to the next healthy key and never retries dead keys.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DATA } from './store.js'
import { readStory, direct } from '../engine/director.js'

export const VOICES = ['Kore', 'Puck', 'Charon', 'Zephyr', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Enceladus', 'Algieba', 'Despina', 'Gacrux', 'Achird', 'Sulafat', 'Sadaltager', 'Vindemiatrix']

export const ELEVENLABS_VOICES = {
  Adam: 'pNInz6obpgDQGcFmaJgB',       // deep viral story narrator
  Antoni: 'ErXwobaYiN019PkySvjV',     // expressive male storyteller
  Rachel: '21m00Tcm4TlvDq8ikWAM',     // calm clear female narrator
  Josh: 'TxGEqnHWrfWFTfGW9XjX',       // energetic young male
  Bella: 'EXAVITQu4vr4xnSDxMaL',      // soft expressive female
  Charlie: 'IKne3meq5aSn9XLyUdCD',    // casual conversational male
  Liam: 'TX3LPaxmHKxFdv7VOQHJ',       // crisp storytelling male
  Charlotte: 'XB0fDUnXU5powFXDhCwa',  // mysterious female
  Brian: 'nPczCjzI2devNBz1zQrb',      // deep cinematic narrator
}

const KEY_STATE_FILE = path.join(DATA, 'elevenlabs-state.json')
const keyHash = k => crypto.createHash('sha256').update(k).digest('hex').slice(0, 16)

function loadKeyState() {
  try {
    return fs.existsSync(KEY_STATE_FILE) ? JSON.parse(fs.readFileSync(KEY_STATE_FILE, 'utf8')) : { exhausted: {} }
  } catch {
    return { exhausted: {} }
  }
}

function saveKeyState(state) {
  fs.writeFileSync(KEY_STATE_FILE, JSON.stringify(state, null, 2), { mode: 0o600 })
}

// Collects up to 50 ElevenLabs API keys from:
// ELEVENLABS_API_KEYS (comma-separated), ELEVENLABS_API_KEY, and ELEVENLABS_API_KEY_1..ELEVENLABS_API_KEY_50
export function collectElevenLabsKeys() {
  const raw = []
  if (process.env.ELEVENLABS_API_KEYS) {
    raw.push(...process.env.ELEVENLABS_API_KEYS.split(/[\s,;]+/))
  }
  if (process.env.ELEVENLABS_API_KEY) raw.push(process.env.ELEVENLABS_API_KEY)
  for (let i = 1; i <= 50; i++) {
    const val = process.env[`ELEVENLABS_API_KEY_${i}`]
    if (val) raw.push(val)
  }
  return [...new Set(raw.map(s => s.trim()).filter(Boolean))].slice(0, 50)
}

export function getHealthyElevenLabsKeys() {
  const keys = collectElevenLabsKeys()
  const state = loadKeyState()
  return keys.filter(k => !state.exhausted?.[keyHash(k)])
}

export function markKeyExhausted(key, reason = 'quota_exceeded') {
  const state = loadKeyState()
  state.exhausted ||= {}
  state.exhausted[keyHash(key)] = { reason: String(reason).slice(0, 120), at: new Date().toISOString() }
  saveKeyState(state)
  const left = getHealthyElevenLabsKeys().length
  console.warn(`ElevenLabs key (${keyHash(key)}) marked exhausted (${reason}). Healthy keys remaining: ${left}`)
}

export function resetExhaustedKeys() {
  saveKeyState({ exhausted: {} })
  return collectElevenLabsKeys().length
}

export function keyStats() {
  const total = collectElevenLabsKeys().length
  const healthy = getHealthyElevenLabsKeys().length
  return { total, healthy, exhausted: Math.max(0, total - healthy) }
}

const isQuotaError = (status, body) =>
  status === 401 ||
  status === 402 ||
  status === 429 ||
  /quota|insufficient|credit|limit|exceeded|payment|unauthorized/i.test(body || '')

export const english = c => !c?.language || /^en(glish)?$/i.test(c.language.trim())

export function provider(channel) {
  const forced = (process.env.TTS_PROVIDER || '').toLowerCase()
  if (forced === 'local') return 'local'
  if (forced === 'elevenlabs' && getHealthyElevenLabsKeys().length) return 'elevenlabs'
  if (forced === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini'
  if (getHealthyElevenLabsKeys().length) return 'elevenlabs'
  if (channel && (!english(channel) || !!channel.narrator) && process.env.GEMINI_API_KEY) return 'gemini'
  return 'local'
}

export const wanted = c => provider(c) !== 'local'

export function pcm16ToF32Base64(buf) {
  const samples = Math.floor(buf.length / 2)
  const f32 = new Float32Array(samples)
  for (let i = 0; i < samples; i++) f32[i] = buf.readInt16LE(i * 2) / 32768
  return Buffer.from(f32.buffer).toString('base64')
}

export function resolveElevenLabsVoice(nameOrId) {
  if (!nameOrId) return process.env.ELEVENLABS_VOICE_ID || ELEVENLABS_VOICES.Adam
  const match = Object.entries(ELEVENLABS_VOICES).find(([k]) => k.toLowerCase() === String(nameOrId).trim().toLowerCase())
  if (match) return match[1]
  if (/^[A-Za-z0-9]{15,40}$/.test(String(nameOrId).trim())) return String(nameOrId).trim()
  return process.env.ELEVENLABS_VOICE_ID || ELEVENLABS_VOICES.Adam
}

export function cast(speakers, narrator = 'Charon') {
  const free = VOICES.filter(v => v !== narrator)
  return Object.fromEntries([...new Set(speakers)].map((s, i) => [s, s === 'narrator' ? narrator : free[i % free.length]]))
}

export function castElevenLabs(speakers, narratorId) {
  const narrator = resolveElevenLabsVoice(narratorId)
  const pool = Object.values(ELEVENLABS_VOICES).filter(id => id !== narrator)
  return Object.fromEntries([...new Set(speakers)].map((s, i) => [s, s === 'narrator' ? narrator : pool[i % pool.length]]))
}

async function fetchElevenLabsLine(voiceId, text, model, signal) {
  let lastErr = 'No healthy ElevenLabs API keys available.'
  const candidates = getHealthyElevenLabsKeys()
  for (const apiKey of candidates) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=pcm_24000`, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'content-type': 'application/json',
        accept: 'audio/pcm',
      },
      body: JSON.stringify({
        text,
        model_id: model,
        voice_settings: {
          stability: 0.42,
          similarity_boost: 0.78,
          style: 0.35,
          use_speaker_boost: true,
        },
      }),
      signal: AbortSignal.any([AbortSignal.timeout(90000), ...(signal ? [signal] : [])]),
    })
    if (r.ok) {
      const pcm16 = Buffer.from(await r.arrayBuffer())
      if (!pcm16.length) throw Error('ElevenLabs sent no sound.')
      return pcm16ToF32Base64(pcm16)
    }
    const errText = (await r.text()).slice(0, 200)
    if (isQuotaError(r.status, errText)) {
      markKeyExhausted(apiKey, `HTTP ${r.status}: ${errText}`)
      lastErr = `ElevenLabs ${r.status} (rotated key): ${errText}`
      continue
    }
    throw Error(`ElevenLabs ${r.status}: ${errText}`)
  }
  throw Error(lastErr)
}

async function speakElevenLabs(talk, channel, signal) {
  if (!getHealthyElevenLabsKeys().length) throw Error('All ElevenLabs API keys are exhausted or unset.')
  const model = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2'
  const voices = castElevenLabs(talk.map(s => s.voice), channel?.narrator || process.env.ELEVENLABS_VOICE_ID)
  const out = []
  for (const s of talk) {
    out.push(await fetchElevenLabsLine(voices[s.voice], s.text, model, signal))
  }
  return out
}

async function speakGemini(talk, channel, signal) {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw Error('This channel uses Gemini voices: set GEMINI_API_KEY.')
  const { execFileSync } = await import('node:child_process')
  const voices = cast(talk.map(s => s.voice), channel?.narrator || undefined)
  const model = process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts'
  const out = []
  for (const s of talk) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: s.text }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voices[s.voice] } } },
        },
      }),
      signal: AbortSignal.any([AbortSignal.timeout(90000), ...(signal ? [signal] : [])]),
    })
    if (!r.ok) {
      const raw = await r.text()
      let msg = raw
      try { msg = JSON.parse(raw)?.error?.message || raw } catch {}
      throw Error(`Gemini voice ${r.status}: ${String(msg).replace(/\s+/g, ' ').slice(0, 200)}`)
    }
    const wav = (await r.json()).candidates?.[0]?.content?.parts?.[0]?.inlineData?.data
    if (!wav) throw Error('Gemini sent no sound.')
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', '24000', 'pipe:1'], { input: Buffer.from(wav, 'base64'), maxBuffer: 5e7 })
    out.push(pcm.toString('base64'))
  }
  return out
}

export async function speakAll(story, channel, signal) {
  const { lines, chars } = readStory(story)
  const talk = direct(lines, chars).filter(s => s.text)
  const p = provider(channel)
  if (p === 'elevenlabs') return speakElevenLabs(talk, channel, signal)
  if (p === 'gemini') return speakGemini(talk, channel, signal)
  return []
}
