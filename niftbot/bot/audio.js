// Background audio, dreamcore ambience, and sound effects mixing.
// Uses user-supplied royalty-free tracks in bot/assets/music/ when present,
// or generates an original copyright-safe dreamcore/ambient pad with FFmpeg.
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
export const MUSIC_DIR = () => process.env.MUSIC_DIR || path.join(import.meta.dirname, 'assets', 'music')
export const SFX_DIR = () => process.env.SFX_DIR || path.join(import.meta.dirname, 'assets', 'sfx')

const AUDIO_EXT = /\.(mp3|wav|m4a|ogg|flac)$/i

// Picks a matching track from bot/assets/music/ (e.g. dreamcore.mp3, dark.mp3, funny.mp3)
export function pickMusic(mood = 'dreamcore') {
  const dir = MUSIC_DIR()
  if (!fs.existsSync(dir)) return null
  const files = fs.readdirSync(dir).filter(f => AUDIO_EXT.test(f))
  if (!files.length) return null
  const key = String(mood || '').toLowerCase()
  const match =
    files.find(f => f.toLowerCase().includes(key)) ||
    (key === 'dark' || key === 'aura' ? files.find(f => /aura|phonk/i.test(f)) : null) ||
    files.find(f => /dream|nostalg|lofi|ambient|town/i.test(f)) ||
    files[Math.floor(Math.random() * files.length)]
  return path.join(dir, match)
}

// Reads the music mood from story header (e.g. `music: dark` or `title: ... aura`)
export function storyMood(story = '') {
  const m = story.match(/^music:\s*([a-z0-9_-]+)/im)
  const mood = m ? m[1].toLowerCase() : 'dreamcore'
  if (mood === 'dark' && /\bfx=[^\n]*(slow|impact|drop)\b/i.test(story)) return 'aura'
  return mood
}

// Synthesizes a subtle, copyright-free dreamcore/nostalgia ambient pad (warm chord + echo + lowpass)
export async function generateAmbientTrack(outFile, seconds, mood = 'dreamcore', signal) {
  const dur = Math.max(5, Math.ceil((seconds || 45) + 2))
  // Chord frequencies tuned to evoke nostalgia / eerie calm / upbeat / tense
  const chords = {
    dreamcore: [220, 261.63, 329.63, 392.0],   // Am7 warm nostalgic pad
    nostalgia: [196, 246.94, 293.66, 369.99],  // Gmaj7 wistful
    dark: [110, 130.81, 164.81, 207.65],       // dark suspense
    mystery: [146.83, 174.61, 220.0, 261.63],  // Dm7 eerie
    happy: [261.63, 329.63, 392.0, 493.88],    // Cmaj7 bright
    funny: [293.66, 369.99, 440.0, 523.25],    // bouncy light pad
    intense: [98.0, 146.83, 196.0, 233.08],    // low driving tension
  }
  const freqs = chords[mood] || chords.dreamcore
  const expr = freqs.map((f, i) => `${(0.18 / (i + 1)).toFixed(3)}*sin(2*PI*${f}*t*(1+0.002*sin(2*PI*0.18*t)))`).join('+')
  const filter = `lowpass=f=900,aecho=0.8:0.88:120|240:0.35|0.22,afade=t=in:ss=0:d=1.5,afade=t=out:st=${Math.max(1, dur - 2.5)}:d=2.5,volume=0.65`
  await run('ffmpeg', [
    '-v', 'error', '-y',
    '-f', 'lavfi', '-i', `aevalsrc=${expr}:s=44100:d=${dur}`,
    '-af', filter,
    '-c:a', 'pcm_s16le',
    outFile,
  ], { maxBuffer: 2e7, signal })
  return outFile
}

// Builds FFmpeg input + filter args to duck background music under narration and hit ~-14 LUFS
export function buildMixArgs(bgmPath, volume = +process.env.BGM_VOLUME || 0.16) {
  const safeVol = Math.min(0.45, Math.max(0.03, volume))
  return {
    inputs: ['-stream_loop', '-1', '-i', bgmPath],
    filter: `[1:a]volume=${safeVol.toFixed(2)},lowpass=f=2200[bgm];[0:a]dynaudnorm=f=150:g=11[vox];[vox][bgm]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`,
    map: ['-map', '0:v:0', '-map', '[aout]'],
  }
}

export async function prepareBgm(story, seconds, tempFile, signal) {
  if (process.env.BGM_ENABLED === 'false') return null
  const mood = storyMood(story)
  if (mood === 'none') return null
  const custom = pickMusic(mood)
  if (custom) return { path: custom, temp: false, mood }
  try {
    await generateAmbientTrack(tempFile, seconds, mood, signal)
    return { path: tempFile, temp: true, mood }
  } catch (e) {
    console.warn('Could not generate ambient BGM:', e.message)
    return null
  }
}
