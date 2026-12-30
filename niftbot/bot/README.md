# Shorts studio bot

A Discord bot that writes a story, renders it with the SpiritReels engine and waits for your approval.
Commands: `/panel`, `/create`, `/help`. The bot's name is whatever you call the Discord application.

## What works
- Roblox-style videos, 1080x1920 H.264 + AAC, offline voices (English), in 114 story styles (`styles.js`)
- Writing with Gemini, or paste a finished story (no key needed)
- Up to 10 YouTube and 10 TikTok channels, manual or automatic, approve or reject in Discord
- YouTube upload; TikTok draft upload to the account's inbox (or post by hand without keys)
- Trend research for automatic channels (Gemini web search), a thumbnail for each video
- Roblox players: type usernames or IDs in the /create form and their avatars are fetched and animated (up to 4)
- Your face pack: copy the PNGs into `bot/assets/faces/` and expressions use them (that folder is never committed)
- About 100 styles in 10 families (Roblox 3D, Stickman, Minecraft, Cartoon, Knowledge, Narrator, Comedy, UI and tech, More). Each is a writing brief with its own look and sound
- Per channel: language, Gemini narrator voice, caption preset (pop, karaoke, box, none), visibility, quality, YouTube publish hour
- "Anything" styles: the AI invents new characters, places and moves for each topic and draws them (2D, SVG) or builds them (3D, blocks). The design is data, never code, and is stored under `=== art` in the story
- A 2D cartoon engine (`look: flat`), built on your cartoon-short-kit characters
- Stickman, block-world and 3D cartoon looks; a duck and a furry monster (`fx=duck`, `fx=monster`)

## Not built
The 2D cartoon backend (cartoon-short-kit needs hand-written scene code for every video); TikTok direct public posting
(needs TikTok's app audit); AI image and video models (need a graphics card); multiple voice providers and languages;
PostgreSQL, Redis and TypeScript (one process and a JSON file do this job).

## Run it
It needs a machine that **stays on** (a bot keeps a connection open), about 4 GB of memory, and Node 22.

1. discord.com/developers: new application, Bot, copy the token. Under OAuth2 pick scopes `bot` and
   `applications.commands` with Send Messages and Attach Files, and open the link to invite it.
2. Copy `.env.example` to `.env` and fill it in.
3. From the repository root: `docker build -f bot/Dockerfile -t studio .` then
   `docker run -d --restart unless-stopped --env-file bot/.env -v studio-data:/app/bot/data studio`

Without Docker: install ffmpeg, then `cd bot && npm install && npx playwright install --with-deps chromium && npm start`.

Test: `npm test`, or `npm test -- render` to make a real video.

## TikTok
Make an app at developers.tiktok.com with the Content Posting API and Login Kit, get `video.upload` approved,
authorise each account once and save its refresh token as `TT_REFRESH_TOKEN_<slot>`.

## YouTube
1. In Google Cloud, enable "YouTube Data API v3" and make an OAuth client of type "Desktop app".
2. Add the channel in Discord and note its slot number.
3. On your own computer: `YT_CLIENT_ID=... YT_CLIENT_SECRET=... node youtube-auth.js`, then save the result as `YT_REFRESH_TOKEN_<slot>`.

Until Google has audited your API project, uploads stay **private**, so you publish them by hand in YouTube Studio.
While the OAuth app is in "Testing", the refresh token expires after 7 days; set it to "In production".

Videos are marked as AI-made and not made for kids. Change `youtube.js` if a channel is made for kids.
The engine is GPL-3.0 (see `../LICENSE`).
