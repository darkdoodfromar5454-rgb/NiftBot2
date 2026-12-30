// Story in, checked MP4 out: the website's own engine runs in headless Chromium.
// Upgraded with configurable FPS (30/60), high-quality H.264 encoding,
// background music mixing/ducking (dreamcore/nostalgia ambience), and -14 LUFS loudness.
import fs from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { chromium } from 'playwright'
import { serve } from '../test/serve.mjs'
import { wanted, speakAll } from './tts.js'
import { avatar } from './roblox.js'
import { faces } from './faces.js'
import { readStory } from '../engine/director.js'
import { prepareBgm } from './audio.js'
import { planSfx, buildSfxMix } from './sfx.js'
import { makeThumbnail } from './thumbnail.js'

const run = promisify(execFile)
const BIG = { maxBuffer: 2e7 }

export async function render(story, file, { signal, onProgress = () => {}, channel } = {}) {
  if (channel?.captions && !/^captions:/m.test(story)) {
    story = `captions: ${channel.captions}\n${/^---\s*$/m.test(story) ? '' : '---\n'}${story}`
  }
  const voices = wanted(channel) ? await speakAll(story, channel, signal) : []
  const avatars = {}
  for (const who of new Set(readStory(story).chars.map(c => c.look.roblox).filter(Boolean))) {
    avatars[who] = await avatar(who)
  }
  // Warmer, punchier colour for the 3D looks
  const grade = /^look: *flat/m.test(story) ? [] : ['-vf', 'eq=saturation=1.16:contrast=1.07']
  const fps = String(Number(process.env.VIDEO_FPS) || (channel?.quality === 'high' ? 60 : 30))
  const preset = process.env.VIDEO_PRESET || (channel?.quality === 'high' ? 'medium' : 'veryfast')
  const crf = channel?.quality === 'high' ? '16' : '20'

  const server = await serve(0)
  const fallbackChrome = (() => {
    const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/ms-playwright'
    const candidates = [
      process.env.CHROMIUM_PATH,
      chromium.executablePath(),
      `${base}/chrome-headless-shell-linux64/chrome-headless-shell`,
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/google-chrome',
    ].filter(Boolean)
    for (const c of candidates) {
      if (fs.existsSync(c)) return c
    }
    try {
      for (const entry of fs.readdirSync(base)) {
        const shellBin = `${base}/${entry}/chrome-headless-shell-linux64/chrome-headless-shell`
        const fullBin = `${base}/${entry}/chrome-linux64/chrome`
        if (fs.existsSync(fullBin)) return fullBin
        if (fs.existsSync(shellBin)) return shellBin
      }
    } catch {}
    return undefined
  })()
  const browser = await chromium.launch({
    ...(fallbackChrome ? { executablePath: fallbackChrome } : {}),
    args: [
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-dev-shm-usage',
      '--no-sandbox',
    ],
  })
  const stop = () => browser.close().catch(() => {})
  signal?.addEventListener('abort', stop)
  const raw = file + '.raw.mp4'
  const bgmTemp = file + '.bgm.wav'
  let bgm = null
  try {
    signal?.throwIfAborted()
    const page = await browser.newPage()
    const base = `http://127.0.0.1:${server.address().port}/`
    // Nothing outside this machine is needed to draw a video
    await page.route(u => !u.href.startsWith(base) && !u.protocol.startsWith('blob') && !u.protocol.startsWith('data'), r => r.abort())
    await page.exposeFunction('progress', onProgress)
    await page.goto(base)
    await page.waitForFunction('window.pageReady')
    const data = await page.evaluate(async ([text, voices, avatars, faces]) => {
      const load = async src => { const i = new Image(); i.src = src; await i.decode(); return i }
      for (const a of Object.values(avatars)) {
        for (const m of Object.values(a.materials)) {
          if (m.map) m.map = await load(m.map)
        }
      }
      window.AVATARS = avatars
      window.FACEART = Object.fromEntries(await Promise.all(Object.entries(faces).map(async ([mood, src]) => [mood, await load(src)])))
      const mine = voices.map(v => new Float32Array(Uint8Array.from(atob(v), c => c.charCodeAt(0)).buffer))
      const maker = await import('/maker.js')
      let last = -1
      const video = await maker.make(text, {
        mine,
        on: (step, x) => {
          const p = Math.floor((x || 0) * 10)
          if (step === 'picture' && p !== last) progress((last = p) * 10)
        },
      })
      return new Promise(ok => {
        const f = new FileReader()
        f.onload = () => ok(f.result.split(',')[1])
        f.readAsDataURL(video.blob)
      })
    }, [story, voices, avatars, faces()])
    fs.writeFileSync(raw, Buffer.from(data, 'base64'))

    // Probe raw duration so SFX line timestamps match the actual video length
    const rawDuration = await probeDuration(raw).catch(() => Number(channel?.seconds) || 45)
    bgm = await prepareBgm(story, rawDuration, bgmTemp, signal)
    const sfxEvents = process.env.SFX_ENABLED === 'false' ? [] : planSfx(story, rawDuration)
    const bgmVol = Math.min(0.45, Math.max(0.03, +process.env.BGM_VOLUME || 0.16)).toFixed(2)

    const inputs = ['-i', raw]
    const filterParts = [`[0:a]dynaudnorm=f=150:g=11[vox]`]
    const mixLabels = ['[vox]']
    if (bgm) {
      inputs.push('-stream_loop', '-1', '-i', bgm.path)
      filterParts.push(`[1:a]volume=${bgmVol},lowpass=f=2200[bgm]`)
      mixLabels.push('[bgm]')
    }
    const sfxMix = buildSfxMix(sfxEvents, bgm ? 2 : 1)
    if (sfxMix.labels.length) {
      inputs.push(...sfxMix.inputs)
      filterParts.push(...sfxMix.filterParts)
      mixLabels.push(...sfxMix.labels)
    }
    const audioFilter = mixLabels.length > 1
      ? `${filterParts.join(';')};${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`
      : null

    const ffmpegArgs = [
      '-v', 'error', '-y',
      ...inputs,
      ...(audioFilter ? ['-filter_complex', audioFilter, '-map', '0:v:0', '-map', '[aout]'] : ['-af', 'loudnorm=I=-14:TP=-1.5:LRA=11']),
      ...grade,
      '-r', fps,
      '-c:v', 'libx264',
      '-preset', preset,
      '-crf', crf,
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      '-threads', '0',
      file,
    ]
    await run('ffmpeg', ffmpegArgs, { ...BIG, signal })

    const info = await inspect(file)
    info.thumb = file.replace(/\.mp4$/, '.jpg')
    const title = readStory(story).meta?.title || ''
    await makeThumbnail(file, info.thumb, info.seconds, title)

    // Dual Audio Export: clean no-BGM copy (narration + SFX only) for adding trending TikTok audio natively
    if (process.env.DUAL_EXPORT !== 'false' && bgm) {
      const noBgmFile = file.replace(/\.mp4$/, '_no-bgm.mp4')
      try {
        const cleanSfx = buildSfxMix(sfxEvents, 1)
        const cleanInputs = ['-i', raw, ...cleanSfx.inputs]
        const cleanFilter = cleanSfx.labels.length
          ? `[0:a]dynaudnorm=f=150:g=11[vox];${cleanSfx.filterParts.join(';')};[vox]${cleanSfx.labels.join('')}amix=inputs=${cleanSfx.labels.length + 1}:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`
          : null
        await run('ffmpeg', [
          '-v', 'error', '-y',
          ...cleanInputs,
          ...(cleanFilter ? ['-filter_complex', cleanFilter, '-map', '0:v:0', '-map', '[aout]'] : ['-af', 'loudnorm=I=-14:TP=-1.5:LRA=11']),
          '-c:v', 'copy',
          '-c:a', 'aac',
          '-b:a', '192k',
          '-movflags', '+faststart',
          noBgmFile,
        ], { ...BIG, signal })
        info.noBgmFile = noBgmFile
      } catch (e) {
        console.warn('No-BGM export skipped:', e.message)
      }
    }
    return info
  } finally {
    signal?.removeEventListener('abort', stop)
    fs.rmSync(raw, { force: true })
    if (bgm?.temp) fs.rmSync(bgmTemp, { force: true })
    await browser.close().catch(() => {})
    server.close()
  }
}

export async function probeDuration(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file])
  return Math.max(1, +stdout.trim() || 0)
}

export async function inspect(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,width,height', '-of', 'json', file])
  const info = JSON.parse(stdout)
  const video = info.streams.find(s => s.width)
  const seconds = +info.format.duration
  if (!video || video.width !== 1080 || video.height !== 1920) throw Error('Quality check: not 1080x1920')
  if (!info.streams.some(s => s.codec_name === 'aac')) throw Error('Quality check: no sound')
  const { stderr } = await run('ffmpeg', ['-i', file, '-vf', 'blackdetect=d=1:pix_th=0.05', '-an', '-f', 'null', '-'], BIG)
  const black = [...stderr.matchAll(/black_duration:([\d.]+)/g)].reduce((a, m) => a + +m[1], 0)
  if (black > seconds / 3) throw Error('Quality check: mostly black picture')
  return { seconds }
}

// Discord has a small upload limit, so it gets a smaller copy when the video is too big.
export async function preview(file, seconds, maxMB = +process.env.DISCORD_MAX_MB || 10) {
  if (fs.statSync(file).size < maxMB * 1e6) return file
  const out = file.replace(/\.mp4$/, '.preview.mp4')
  const rate = Math.max(250000, Math.floor((maxMB * 8e6 * 0.85) / Math.max(1, seconds) - 96000))
  await run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-vf', 'scale=540:-2', '-c:v', 'libx264', '-b:v', String(rate), '-maxrate', String(rate), '-bufsize', String(rate), '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', out], BIG)
  return out
}
