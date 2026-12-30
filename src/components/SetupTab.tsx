import { useState } from 'react'
import { Check, CheckCircle2, Copy, ExternalLink, ShieldCheck, XCircle } from 'lucide-react'
import type { StatusResponse } from '../types'

interface SetupTabProps {
  status: StatusResponse
}

export function SetupTab({ status }: SetupTabProps) {
  const [copied, setCopied] = useState(false)

  const copyHealth = () => {
    navigator.clipboard?.writeText(status.runtime.healthUrl).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="space-y-6">
      {/* Environment Secrets Checklist */}
      <div className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#5865F2]" />
              Environment Secrets Status
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Keys are read strictly from server environment secrets and are never entered or exposed in the browser.
            </p>
          </div>
          <a
            href={status.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-[#8a94ff] hover:underline inline-flex items-center gap-1"
          >
            GitHub: NiftBot
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="divide-y divide-zinc-800/70 rounded-lg border border-zinc-800/80 bg-[#0b0d12]/60 overflow-hidden">
          {status.secrets.map((sec) => (
            <div key={sec.key} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-white">{sec.label}</span>
                  <span className="text-[11px] text-zinc-500">{sec.required ? 'Required' : 'Optional'}</span>
                </div>
                <div className="font-mono text-[11px] text-zinc-400 mt-0.5 break-all">{sec.key}</div>
                <div className="text-xs text-zinc-500 mt-0.5">{sec.note}</div>
              </div>
              <div className="shrink-0">
                {sec.configured ? (
                  <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-800/70 px-2.5 py-1 text-xs font-medium text-zinc-300">
                    <XCircle className="w-3.5 h-3.5 text-amber-400" />
                    Missing
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Discord Developer Portal Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Discord Developer Portal Checklist</h3>
          <ol className="space-y-2.5 text-xs text-zinc-300 list-decimal list-inside leading-relaxed">
            <li>
              Open <a href="https://discord.com/developers/applications" target="_blank" rel="noreferrer" className="text-[#8a94ff] hover:underline">discord.com/developers</a>, create an app, go to <strong>Bot</strong>, and copy the Bot Token into <code className="text-zinc-200">DISCORD_TOKEN</code>.
            </li>
            <li>
              Under <strong>Bot → Privileged Gateway Intents</strong>, enable <strong>Message Content Intent</strong> so <code className="text-zinc-200">@NiftBot</code> and Yes/No onboarding replies work.
            </li>
            <li>
              Under <strong>OAuth2 → URL Generator</strong>, select scopes <code className="text-zinc-200">bot</code> and <code className="text-zinc-200">applications.commands</code>.
            </li>
            <li>
              Enable permissions: Manage Channels, Send Messages, Create Public Threads, Send Messages in Threads, Embed Links, Attach Files, Read Message History.
            </li>
            <li>
              Enable Developer Mode in Discord, copy your User ID, and save it to <code className="text-zinc-200">OWNER_IDS</code>.
            </li>
          </ol>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">24/7 Health Check & Hosting</h3>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Point UptimeRobot at your <code className="text-zinc-200">/health</code> endpoint for monitoring. For uninterrupted 24/7 Discord uptime and persistent disk, the imported repo includes <code className="text-zinc-200">render.yaml</code>, <code className="text-zinc-200">docker-compose.yml</code>, and <code className="text-zinc-200">bot/Dockerfile</code> for Oracle Cloud Free (ARM), Render, or Railway (4 GB RAM recommended).
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2">
            <code className="text-xs text-emerald-300 truncate flex-1">{status.runtime.healthUrl}</code>
            <button
              onClick={copyHealth}
              className="inline-flex items-center gap-1 rounded border border-zinc-700 hover:border-zinc-500 px-2.5 py-1 text-xs text-zinc-200 shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-zinc-800/70 bg-[#0b0d12]/60 px-3 py-2">
              <div className="text-zinc-500">Runtime</div>
              <div className="font-mono text-zinc-200 mt-0.5">Node {status.runtime.node}</div>
            </div>
            <div className="rounded-lg border border-zinc-800/70 bg-[#0b0d12]/60 px-3 py-2">
              <div className="text-zinc-500">Model</div>
              <div className="font-mono text-zinc-200 mt-0.5 truncate">{status.runtime.geminiModel}</div>
            </div>
            <div className="rounded-lg border border-zinc-800/70 bg-[#0b0d12]/60 px-3 py-2">
              <div className="text-zinc-500">Encoding</div>
              <div className="font-mono text-zinc-200 mt-0.5">{status.runtime.videoFps}fps · {status.runtime.videoPreset}</div>
            </div>
            <div className="rounded-lg border border-zinc-800/70 bg-[#0b0d12]/60 px-3 py-2">
              <div className="text-zinc-500">Dual Export</div>
              <div className="font-mono text-zinc-200 mt-0.5">{status.runtime.dualExport ? 'Enabled' : 'Disabled'}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
