// A player's avatar from Roblox's public web API: the 3D model, its textures and skin colour.
// The models belong to their creators; they are kept in memory for one render only.
const json = async (url, options) => {
  const r = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) })
  if (!r.ok) throw Error(`Roblox ${r.status} for ${new URL(url).pathname}`)
  return r.json()
}
const file = async url => {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw Error(`Roblox file ${r.status}`)
  return Buffer.from(await r.arrayBuffer())
}

// Roblox picks the file server from the hash itself
export function cdn(hash) {
  if (!/^[\w-]{20,}$/.test(hash)) throw Error('Roblox sent an unexpected file name')
  let n = 31
  for (const ch of hash.slice(0, 32)) n ^= ch.charCodeAt(0)
  return `https://t${n % 8}.rbxcdn.com/${hash}`
}

export async function userId(who) {
  if (/^\d+$/.test(who)) return who
  const { data } = await json('https://users.roblox.com/v1/usernames/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usernames: [who], excludeBannedUsers: true }) })
  if (!data?.[0]) throw Error(`No Roblox player is called "${who}"`)
  return String(data[0].id)
}

export function materials(mtl) {
  const out = {}
  let m
  for (const line of mtl.split('\n')) {
    const [key, ...rest] = line.trim().split(/\s+/)
    if (key === 'newmtl') m = out[rest[0]] = {}
    else if (m && key === 'map_Kd') m.map = rest.at(-1)
    else if (m && key === 'map_d') m.cut = true
  }
  return out
}

export async function avatar(who) {
  const id = await userId(who)
  let thumb
  for (let tries = 0; tries < 6; tries++) {
    thumb = await json(`https://thumbnails.roblox.com/v1/users/avatar-3d?userId=${id}`)
    if (thumb.state !== 'Pending') break
    await new Promise(r => setTimeout(r, 2000))
  }
  if (thumb?.state !== 'Completed') throw Error(`Roblox has no 3D avatar for "${who}" (${thumb?.state})`)
  const info = await json(thumb.imageUrl)
  const mats = materials(String(await file(cdn(info.mtl))))
  const textures = {}
  for (const hash of info.textures.slice(0, 40)) textures[hash] = `data:image/png;base64,${(await file(cdn(hash))).toString('base64')}`
  for (const m of Object.values(mats)) m.map = textures[m.map]
  // the camera of the thumbnail looks at the front
  const mid = k => (info.aabb.min[k] + info.aabb.max[k]) / 2
  const front = info.camera?.position ? [info.camera.position.x - mid('x'), info.camera.position.z - mid('z')] : [0, -1]
  const colors = await json(`https://avatar.roblox.com/v2/avatar/users/${id}/avatar`).catch(() => null)
  const skin = colors?.bodyColor3s?.headColor3
  return { obj: String(await file(cdn(info.obj))), materials: mats, front, skin: skin ? `#${skin}` : '#d9a679' }
}
