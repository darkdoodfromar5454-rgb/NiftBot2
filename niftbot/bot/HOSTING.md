# 24/7 Hosting & UptimeRobot Setup Guide

Because this bot renders 1080×1920 3D/2D videos using **headless Chromium (Playwright) + FFmpeg**, it needs:
- **RAM:** at least **4 GB** recommended (2 GB minimum with swap; 512 MB free tiers like Render Free / Koyeb Free / Google `e2-micro` alone will run out of memory while rendering).
- **Disk:** ~5–10 GB for Chromium, Node, FFmpeg, and temporary video renders.
- **Persistent WebSocket** to Discord (plus the built-in `/health` HTTP server on port `3000`).

---

## Option 1: Best Free 24/7 Host — Oracle Cloud Always Free (ARM)
Oracle Cloud's Always Free tier gives up to **24 GB RAM / 4 ARM CPUs** forever:
1. Create an Ubuntu 24.04 VM (`VM.Standard.A1.Flex`, 2–4 OCPU, 12–24 GB RAM).
2. Open TCP port `3000` (optional if using UptimeRobot over HTTP).
3. SSH in and run:
   ```bash
   sudo apt update && sudo apt install -y docker.io docker-compose-v2 git
   git clone https://github.com/darkdoodfromar5454-rgb/NiftBot.git
   cd NiftBot
   cp bot/.env.example bot/.env
   nano bot/.env   # Fill in DISCORD_TOKEN, OWNER_IDS, ELEVENLABS_API_KEY, GEMINI_API_KEY, etc.
   sudo docker compose up -d --build
   ```

## Option 2: Google Cloud Compute Engine (VM)
1. Google Cloud Console → **Compute Engine → VM Instances → Create Instance**.
2. Choose **Ubuntu 24.04 LTS**, machine type **`e2-medium` (4 GB RAM)** (recommended for video rendering; free $300 trial credits cover months of usage).
   - *Note:* The Always Free `e2-micro` only has 1 GB RAM; if you try it, add a 4 GB swap file first, though rendering will be slow.
3. Check **Allow HTTP traffic** (or add a firewall rule for TCP `3000`).
4. Run the same `docker compose up -d --build` commands from Option 1!

## Option 3: Render / Railway (One-Click Docker)
- **Render:** Push this repo to GitHub → **New → Blueprint** → select the repo (uses `render.yaml`).
  - Note: set your plan to at least **Standard (2–4 GB RAM)** if rendering videos directly on Render.
- **Railway:** New Project → Deploy from GitHub → set Dockerfile path to `bot/Dockerfile` and add the environment variables from `bot/.env.example`.

---

## UptimeRobot Setup (24/7 Monitoring)
The bot now runs a lightweight health server at:
```
http://<YOUR-SERVER-IP-OR-DOMAIN>:3000/health
```
It returns `200 OK` JSON with `{ ok, status, uptimeSeconds, bot, guilds, channels, queue }`.

1. Go to [uptimerobot.com](https://uptimerobot.com) and create a free account.
2. Click **+ Add New Monitor**.
3. **Monitor Type:** `HTTP(s)`
4. **Friendly Name:** `NiftBot Discord`
5. **URL:** `http://<YOUR-SERVER-IP-OR-DOMAIN>:3000/health` (or your Render/Railway HTTPS URL + `/health`)
6. **Monitoring Interval:** `5 minutes`
7. Click **Create Monitor**. UptimeRobot will alert you if the bot ever goes offline and keep HTTP-based hosts awake!

---

## Discord Developer Portal Checklist
1. **Bot → Privileged Gateway Intents:** enable **Message Content Intent** (required so the bot can read `Yes`/`No` onboarding replies and `@mention` prompts in `#chat`).
2. **OAuth2 → URL Generator:**
   - Scopes: `bot`, `applications.commands`
   - Permissions: **Manage Channels**, **Send Messages**, **Create Public Threads**, **Send Messages in Threads**, **Embed Links**, **Attach Files**, **Read Message History**
3. Invite the bot to your server — it will automatically send the welcome & onboarding message!
