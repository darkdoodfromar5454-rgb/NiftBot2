// Automated Viral Thumbnail Designer.
// Extracts a punchy frame from the video, boosts contrast/saturation, adds subtle vignette,
// and overlays a bold 2-4 word hook title (yellow/white with thick black outline).
import fs from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

function escapeDrawtext(text = '') {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/[\r\n]+/g, ' ')
    .trim()
}

export function hookHeadline(title = '') {
  const clean = String(title || 'WAIT FOR IT')
    .replace(/[|•\-–—].*$/, '')
    .replace(/[^A-Za-z0-9!?'" ]+/g, ' ')
    .trim()
  const words = clean.split(/\s+/).filter(Boolean).slice(0, 4)
  return (words.join(' ') || 'WAIT FOR IT').toUpperCase()
}

function findFont() {
  const candidates = [
    '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    'C:/Windows/Fonts/impact.ttf',
    'C:/Windows/Fonts/arialbd.ttf',
  ]
  return candidates.find(f => fs.existsSync(f)) || null
}

export async function makeThumbnail(videoFile, outFile, seconds = 10, title = '') {
  // Sample ~22% into the video (usually past dark fade-in, mid-action)
  const at = Math.min(Math.max(0.8, seconds * 0.22), Math.max(0.5, seconds - 0.5))
  const headline = escapeDrawtext(hookHeadline(title))
  const font = findFont()
  const fontArg = font ? `:fontfile='${font.replace(/\\/g, '/').replace(/:/g, '\\:')}'` : ''

  const vf = font
    ? `eq=saturation=1.28:contrast=1.14:brightness=0.02,vignette=PI/4,drawtext=text='${headline}'${fontArg}:fontsize=96:fontcolor=yellow:borderw=10:bordercolor=black:shadowx=4:shadowy=4:shadowcolor=black@0.8:x=(w-text_w)/2:y=h*0.14`
    : `eq=saturation=1.28:contrast=1.14:brightness=0.02,vignette=PI/4`

  try {
    await run('ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', videoFile, '-frames:v', '1', '-vf', vf, '-q:v', '2', outFile])
  } catch {
    // Fallback if drawtext fails on a minimal FFmpeg build
    await run('ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', videoFile, '-frames:v', '1', '-q:v', '3', outFile])
  }
  return outFile
}
