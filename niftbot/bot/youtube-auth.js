// Run once per YouTube channel on your own computer: node youtube-auth.js
// Needs YT_CLIENT_ID and YT_CLIENT_SECRET of a "Desktop app" OAuth client. Prints the refresh token.
import http from 'node:http'
import crypto from 'node:crypto'

const { YT_CLIENT_ID: id, YT_CLIENT_SECRET: secret } = process.env
if (!id || !secret) throw Error('Set YT_CLIENT_ID and YT_CLIENT_SECRET first.')
const redirect = 'http://127.0.0.1:8765'
const state = crypto.randomUUID()
console.log('Open this link and pick the channel:\n\nhttps://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: redirect, response_type: 'code', scope: 'https://www.googleapis.com/auth/youtube.upload', access_type: 'offline', prompt: 'consent select_account', state }))
const server = http.createServer(async (q, r) => {
  const u = new URL(q.url, redirect)
  if (u.searchParams.get('state') !== state) return r.writeHead(400).end()
  const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code: u.searchParams.get('code'), client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: 'authorization_code' }) }).then(x => x.json())
  r.end('Done. Go back to the terminal.')
  console.log(t.refresh_token ? `\nYT_REFRESH_TOKEN_<slot>=${t.refresh_token}` : t)
  server.close()
}).listen(8765, '127.0.0.1')
