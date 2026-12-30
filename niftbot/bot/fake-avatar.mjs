// A stand-in for Roblox's answers, shaped like theirs: a blocky avatar with a hat, facing -z.
const PARTS = [[0, 3, 0, 2, 2, 1], [-1.5, 3, 0, 1, 2, 1], [1.5, 3, 0, 1, 2, 1], [-0.5, 1, 0, 1, 2, 1], [0.5, 1, 0, 1, 2, 1], [0, 4.6, 0, 1.2, 1.2, 1.2], [0, 5.4, 0, 1.5, 0.5, 1.5]]
export function obj() {
  let n = 0
  return PARTS.map(([x, y, z, w, h, d], i) => {
    const v = [0, 1, 2, 3, 4, 5, 6, 7].map(k => `v ${x + (k & 1 ? w : -w) / 2} ${y + 100 + (k & 2 ? h : -h) / 2} ${z + (k & 4 ? d : -d) / 2}`)
    const f = [[1, 2, 4, 3], [6, 5, 7, 8], [5, 1, 3, 7], [2, 6, 8, 4], [3, 4, 8, 7], [5, 6, 2, 1]].map(q => `f ${q.map((a, j) => `${a + n}/${j + 1}`).join(' ')}`)
    n += 8
    return [`g Player${i + 1}`, `usemtl m${i === 6 ? 1 : 0}`, ...v, ...f].join('\n')
  }).join('\n').replace(/^/, 'vt 0 0\nvt 1 0\nvt 1 1\nvt 0 1\n')
}
export function roblox(png) {
  const hash = c => c.repeat(32)
  const reply = body => ({ ok: true, json: async () => body, arrayBuffer: async () => Buffer.from(body) })
  return async url => {
    url = String(url)
    if (url.includes('usernames/users')) return reply({ data: [{ id: 156 }] })
    if (url.includes('avatar-3d')) return reply({ state: 'Completed', imageUrl: 'https://t0.rbxcdn.com/info' })
    if (url.endsWith('/info')) return reply({ obj: hash('o'), mtl: hash('m'), textures: [hash('a'), hash('b')], aabb: { min: { x: -2, y: 100, z: -1 }, max: { x: 2, y: 106, z: 1 } }, camera: { position: { x: 0, y: 103, z: -10 } } })
    if (url.includes('avatar.roblox.com')) return reply({ bodyColor3s: { headColor3: 'f5cd30' } })
    if (url.endsWith(hash('o'))) return reply(obj())
    if (url.endsWith(hash('m'))) return reply(`newmtl m0\nmap_Kd ${hash('a')}\nnewmtl m1\nmap_Kd ${hash('b')}`)
    return reply(png(url.endsWith(hash('a')) ? 0 : 1))
  }
}
