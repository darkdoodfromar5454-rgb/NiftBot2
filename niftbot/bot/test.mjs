// npm test (add "render" to also make a real video: npm test -- render)
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'))
process.env.OWNER_IDS = '1'
const { check, write, prompt } = await import('./story.js')
const { due, nextRun } = await import('./schedule.js')
const { db } = await import('./store.js')
const Q = await import('./jobs.js')
const { handle, panel, result } = await import('./ui.js')
const { STYLES } = await import('./styles.js')

const story = `title: Test
music: none
---
[place=room who=leo cam=close] Hello there.
[place=street time=night who=leo,girl do=stand says=girl cam=wide] "Do not open it."`
assert.equal(check(story).title, 'Test')
assert.throws(() => check('---\n[place=mars] Hi.'), /Unknown place/)
assert.equal((await write('town', story)).story, story)
for (const s of Object.keys(STYLES)) assert.ok(check(prompt(s, 'x').split('Reply with the story only, in this format:')[1]))

const noon = Date.parse('2026-12-28T12:00:00+02:00')
const c = { id: 'a', mode: 'auto', window: [9, 21], perDay: 2 }
assert.ok(due(c, [], noon))
assert.ok(!due(c, [], Date.parse('2026-12-28T23:00:00+02:00')))
assert.ok(!due(c, [{ auto: true, channels: ['a'], status: 'approval', created: noon }], noon))
assert.equal(nextRun(c, 0, () => 0), 6 * 36e5 + 20 * 6e4)

const { chunks } = await import('./tiktok.js')
assert.deepEqual(chunks(100), [[0, 99]])
assert.equal(chunks(70000001).length, 7)
assert.equal(chunks(70000001).at(-1)[1], 70000000)

// Gemini is faked: a refused answer is asked again, and the style keeps its look
const asked = []
const real = globalThis.fetch
process.env.GEMINI_API_KEY = 'test'
globalThis.fetch = async (_, o) => {
  asked.push(o.body)
  const text = asked.length === 1 ? 'trend idea' : asked.length === 2 ? '---\n[cam=upside] Hi.' : story
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) }
}
const made = await write('stick', '', undefined, { research: true })
assert.match(made.story, /^look: stickman\n/)
assert.equal(asked.length, 3)
globalThis.fetch = real
delete process.env.GEMINI_API_KEY

// invented things are designed in a second question, and a design with something missing is asked again
const invent = `title: New
---
[place=moonfair time=night who=zed do=hover] A stranger floats over the fair.`
const art = { cast: { zed: { draw: { head: '<circle cx="300" cy="300" r="120"/>' }, model: { head: [] } } }, places: { moonfair: '<rect width="1080" height="1920"/>' }, sets: { moonfair: { shapes: [] } }, moves: { hover: { keys: [{ all: [0, 1, 0] }] } } }
for (const style of ['anything', 'anything3d']) {
  const answers = [invent, '{"cast":{}}', JSON.stringify(art)]
  process.env.GEMINI_API_KEY = 'test'
  globalThis.fetch = async () => { const text = answers.shift(); return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) } }
  const { story: whole } = await write(style, 'x')
  assert.ok(whole.includes('=== art') && !answers.length)
  globalThis.fetch = real
  delete process.env.GEMINI_API_KEY
}
assert.throws(() => check(invent), /Unknown/)
assert.throws(() => check(`${invent}\n=== art\n{broken`), /JSON/)
assert.throws(() => check(`${story}\n=== art\n{"places":{"street":"<g/>"}}`), /built-in/)

// click through the screens the way Discord would
let shown, form
const click = async (kind, extra) => {
  shown = form = undefined
  const keep = x => { shown = x }
  await handle({ user: { id: '1' }, channelId: 'here', isChatInputCommand: () => kind === 'cmd', isModalSubmit: () => kind === 'modal', reply: keep, update: keep, editReply: keep, deferReply: () => {}, deferUpdate: () => {}, showModal: m => { form = m.toJSON() }, ...extra })
  shown?.components.forEach(x => x.toJSON())
  return JSON.stringify(shown?.components ?? form ?? '')
}
const fields = o => ({ fields: { getTextInputValue: k => o[k] ?? '' } })
assert.match(await click('cmd', { user: { id: '2' }, commandName: 'panel' }), /not allowed/)
for (const commandName of ['panel', 'create', 'help']) await click('cmd', { commandName })
await click('button', { customId: 'new:youtube' })
await click('modal', { customId: 'new:youtube', ...fields({ name: 'Main' }) })
const id = db.channels[0].id
for (const k of ['mode', 'approval', 'approval']) await click('button', { customId: `${k}:${id}` })
await click('button', { customId: `edit:${id}` })
await click('modal', { customId: `edit:${id}`, ...fields({ name: 'Main', seconds: '999', perDay: '3', window: '10-20' }) })
assert.deepEqual([db.channels[0].seconds, db.channels[0].window], [90, [10, 20]])
for (const customId of ['channels', 'create', 'jobs', 'pause', 'pause', 'panel']) await click('button', { customId })

// every style family fits one Discord menu, and a channel keeps styles from several families
const families = Object.values(STYLES).reduce((a, s) => ({ ...a, [s.group]: (a[s.group] || 0) + 1 }), {})
assert.ok(Object.values(families).every(n => n <= 25) && Object.keys(families).length <= 25)
await click('select', { customId: `sgroup:${id}`, values: ['Stickman'] })
await click('select', { customId: `styles:${id}`, values: ['stick', 'stickwar'] })
assert.deepEqual(db.channels[0].styles, ['anything3d', 'stick', 'stickwar'])
await click('select', { customId: 'dgroup', values: ['Knowledge'] })
for (const k of ['captions', 'privacy', 'quality']) await click('button', { customId: `cycle:${id}:${k}` })
assert.deepEqual([db.channels[0].captions, db.channels[0].privacy, db.channels[0].quality], ['word', 'unlisted', 'high'])
await click('button', { customId: `more:${id}` })
await click('modal', { customId: `more:${id}`, ...fields({ language: 'Arabic', narrator: 'kore', hour: '18' }) })
assert.deepEqual([db.channels[0].language, db.channels[0].narrator, db.channels[0].publishHour], ['Arabic', 'Kore', 18])
assert.match(await click('modal', { customId: `more:${id}`, ...fields({ narrator: 'nobody' }) }), /Unknown narrator/)
const { nextAt, local } = await import('./schedule.js')
assert.ok(Date.parse(nextAt(18, noon)) > noon && local(Date.parse(nextAt(18, noon))).hour === 18)
const tts = await import('./tts.js')
assert.ok(tts.wanted({ language: 'French' }) && !tts.wanted({ language: 'English' }) && !tts.wanted(undefined))
assert.equal(tts.cast(['narrator', 'leo', 'girl'], 'Kore').narrator, 'Kore')

assert.equal(check('---\n[place=room who=leo] مرحبا يا صديقي.').title, 'مرحبا يا صديقي.')

// Roblox players become characters, and a pasted story gets them too
const { players } = await import('./story.js')
assert.deepEqual(players('Builder_Man, 156, leo').map(p => p.name), ['builderman', 'playerb', 'playerc'])
assert.match((await write('town', story, undefined, { roblox: 'Builderman' })).story, /character: builderman roblox=Builderman/)
const { cdn, materials, avatar } = await import('./roblox.js')
assert.match(cdn('a'.repeat(32)), /^https:\/\/t7\.rbxcdn\.com\/a+$/)
assert.throws(() => cdn('../x'), /unexpected/)
assert.equal(materials('newmtl a\nmap_Kd abc\nmap_d abc').a.cut, true)

const { roblox } = await import('./fake-avatar.mjs')
const offline = globalThis.fetch
globalThis.fetch = roblox(() => Buffer.from('png'))
const got = await avatar('Builderman')
assert.ok(got.obj.includes('g Player7') && got.skin === '#f5cd30' && got.materials.m1.map.startsWith('data:image/png') && got.front[1] < 0)
globalThis.fetch = offline

// a job goes through the queue, waits for approval, then publishes once
const posted = []
Q.tools.render = async (_, file) => { fs.writeFileSync(file, 'x'); return { seconds: 3 } }
Q.onNotify(async j => posted.push(j.status))
await click('select', { customId: 'dch', values: [id] })
await click('button', { customId: 'idea' })
await click('modal', { customId: 'idea:x', ...fields({ text: story }) })
while (db.jobs[0].status !== 'approval') await new Promise(r => setTimeout(r, 20))
;(await result(db.jobs[0])).components[0].toJSON()
await click('button', { customId: `ok:${db.jobs[0].id}` })
assert.match(await click('button', { customId: `ok:${db.jobs[0].id}` }), /already/)
assert.equal(db.jobs[0].status, 'done')
assert.deepEqual(posted, ['approval', 'done'])
panel().components[0].toJSON()

if (process.argv.includes('render')) {
  const { render } = await import('./render.js')
  const out = path.resolve(process.env.OUT_FILE || path.join(process.env.DATA_DIR, 'v.mp4'))
  console.log(await render(story, out), out)
  console.log(await render(`look: flat\n${story}`, out.replace(/\.mp4$/, '-2d.mp4')))
  for (const look of ['look: flat\n', '']) console.log(await render(`${look}${invent}\n=== art\n${JSON.stringify(art)}`, out.replace(/\.mp4$/, '-new.mp4')))
  // an imported avatar, at a party, with a sign
  const red = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x2255cc:s=64x64', '-frames:v', '1', '-f', 'image2', '-c:v', 'png', 'pipe:1'])
  globalThis.fetch = roblox(() => red)
  const sign = { sets: { yard: { shapes: [{ shape: 'text', text: 'SUMMER PARTY', size: [9, 2], at: [0, 7, -9], back: '#ffd23f', color: '#3a2a6a' }] } } }
  console.log(await render(`title: P\nmusic: none\ncaptions: word\ncharacter: builderman roblox=Builderman\n---\n[place=yard time=night who=builderman,leo fx=party cam=wide do=wave mood=happy] Party time for everybody here.\n=== art\n${JSON.stringify(sign)}`, out.replace(/\.mp4$/, '-party.mp4')))
  globalThis.fetch = offline
  // Gemini voices, faked with a tone, with Arabic words and each caption preset
  const tone = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=1', '-f', 'wav', 'pipe:1']).toString('base64')
  process.env.GEMINI_API_KEY = 'test'
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: tone } }] } }] }) })
  for (const captions of ['box', 'none'])
    console.log(await render('title: A\nmusic: none\n---\n[place=room who=leo cam=close] مرحبا يا صديقي العزيز', out.replace(/\.mp4$/, `-${captions}.mp4`), { channel: { language: 'Arabic', captions } }))
}
console.log('all checks passed')
process.exit(0)
