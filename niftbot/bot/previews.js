// Style preview cache: returns a cached MP4/GIF/PNG preview card for onboarding style selection.
// Drop custom clips in bot/assets/previews/<styleKey>.mp4 (or .gif/.png), or let FFmpeg generate a clean preview card.
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { DATA } from './store.js'
import { STYLES } from './styles.js'

const run = promisify(execFile)
export const PREVIEW_DIR = path.join(import.meta.dirname, 'assets', 'previews')
export const CACHE_DIR = path.join(DATA, 'previews')

const EXTS = ['.mp4', '.gif', '.png', '.jpg']

function colorForGroup(group = '') {
  if (group === 'Aura Reel') return '0x1e0814'
  if (group === 'Roblox 3D') return '0x0d1b2a'
  if (group === 'Stickman') return '0x1a1a1a'
  if (group === 'Minecraft') return '0x102a14'
  if (group === 'Cartoon') return '0x2d1b4e'
  if (group === 'Comedy') return '0x2b2100'
  return '0x111827'
}

export function findCachedPreview(styleKey) {
  for (const dir of [PREVIEW_DIR, CACHE_DIR]) {
    if (!fs.existsSync(dir)) continue
    for (const ext of EXTS) {
      const p = path.join(dir, `${styleKey}${ext}`)
      if (fs.existsSync(p)) return p
    }
  }
  return null
}

// Fast cached PNG preview card (zero lag; generates once per style if FFmpeg is installed)
export async function getOrMakeStylePreview(styleKey) {
  const existing = findCachedPreview(styleKey)
  if (existing) return existing
  const s = STYLES[styleKey]
  if (!s) return null
  fs.mkdirSync(CACHE_DIR, { recursive: true })
  const out = path.join(CACHE_DIR, `${styleKey}.png`)
  const bg = colorForGroup(s.group)
  const title = String(s.name).replace(/[^A-Za-z0-9 :\-]/g, '').slice(0, 32).toUpperCase()
  const sub = String(`${s.group} | ${s.look || 'Roblox 3D'} | ${s.voice}`).replace(/[^A-Za-z0-9 |:\-]/g, '').slice(0, 48)
  const vf = `drawtext=text='${title}':fontsize=44:fontcolor=white:x=(w-text_w)/2:y=h*0.38,drawtext=text='${sub}':fontsize=24:fontcolor=yellow:x=(w-text_w)/2:y=h*0.58`
  try {
    await run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${bg}:s=720x320:d=1`, '-frames:v', '1', '-vf', vf, out])
    return out
  } catch {
    return null
  }
}
