// Lightweight HTTP health-check server for 24/7 hosting & UptimeRobot pings.
import http from 'node:http'

export function startHealthServer(getStatus = () => ({})) {
  const port = Number(process.env.PORT) || 3000
  const startedAt = Date.now()
  const server = http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0]
    if (url === '/' || url === '/health' || url === '/ping') {
      const extra = getStatus() || {}
      const payload = {
        ok: true,
        status: 'online',
        uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
        timestamp: new Date().toISOString(),
        ...extra,
      }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      res.end(JSON.stringify(payload))
      return
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: false, error: 'not found' }))
  })
  server.listen(port, '0.0.0.0', () => {
    console.log(`Health server listening on http://0.0.0.0:${port}/health (UptimeRobot ready)`)
  })
  return server
}
