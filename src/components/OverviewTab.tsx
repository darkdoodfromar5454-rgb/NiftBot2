import { useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clapperboard,
  ExternalLink,
  Layers,
  Play,
  Server,
  Sparkles,
  Terminal,
  Tv,
  Users,
} from 'lucide-react'
import type { ChannelItem, StatusResponse, StoryPreset } from '../types'

interface OverviewTabProps {
  status: StatusResponse
  stories: StoryPreset[]
  channels: ChannelItem[]
  onCreateJob: (payload: { style: string; idea?: string; channelId?: string; storyText?: string }) => Promise<void>
  onNavigate: (tab: 'overview' | 'jobs' | 'channels' | 'setup' | 'console') => void
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

export function OverviewTab({ status, stories, channels, onCreateJob, onNavigate }: OverviewTabProps) {
  const [selectedStyle, setSelectedStyle] = useState(status.styles[0]?.key || 'aura')
  const [idea, setIdea] = useState('')
  const [channelId, setChannelId] = useState('')
  const [presetFile, setPresetFile] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const missingRequired = status.secrets.filter((s) => s.required && !s.configured)
  const activeStyle = status.styles.find((s) => s.key === selectedStyle)

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const preset = stories.find((s) => s.file === presetFile)
      await onCreateJob({
        style: selectedStyle,
        idea: idea.trim() || preset?.title || '',
        channelId: channelId || undefined,
        storyText: preset?.content,
      })
      setIdea('')
      setPresetFile('')
      onNavigate('jobs')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Credentials action banner when Discord secrets are missing */}
      {missingRequired.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-amber-200">
                Add required Discord secrets to bring the bot online
              </h3>
              <p className="text-xs text-amber-200/80 mt-1">
                Missing in environment: {missingRequired.map((s) => s.key).join(', ')}. The server and rendering engine are running and ready to connect once configured.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('setup')}
            className="shrink-0 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 px-3.5 py-2 text-xs font-medium text-amber-100 transition-colors cursor-pointer"
          >
            Open Setup Checklist
          </button>
        </div>
      )}

      {status.limitedIntents && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-amber-200">
                Bot is online with standard intents (slash commands active)
              </h3>
              <p className="text-xs text-amber-200/80 mt-1">
                To enable <code className="text-amber-100">@NiftBot</code> chat replies and Yes/No onboarding messages, turn on <strong>Message Content Intent</strong> under Discord Developer Portal → Bot → Privileged Gateway Intents, then click <strong>Reconnect Bot</strong>.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('setup')}
            className="shrink-0 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 px-3.5 py-2 text-xs font-medium text-amber-100 transition-colors cursor-pointer"
          >
            View Checklist
          </button>
        </div>
      )}

      {status.botError && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-red-200">Discord Connection Error</h3>
            <p className="text-xs text-red-200/80 mt-1 font-mono">{status.botError}</p>
          </div>
        </div>
      )}

      {/* Key metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-4">
          <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
            <span>Discord Servers</span>
            <Server className="w-4 h-4 text-[#5865F2]" />
          </div>
          <div className="mt-2.5 text-2xl font-semibold tracking-tight text-white tabular-nums">
            {status.counts.guilds}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {status.botState === 'online' ? status.botTag || 'Connected' : 'Waiting for login'}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-4">
          <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
            <span>Active Queue</span>
            <Clapperboard className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2.5 text-2xl font-semibold tracking-tight text-white tabular-nums">
            {status.counts.jobsActive}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {status.counts.jobsApproval} awaiting approval · {status.counts.jobsDone} done
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-4">
          <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
            <span>Channels & Series</span>
            <Tv className="w-4 h-4 text-sky-400" />
          </div>
          <div className="mt-2.5 text-2xl font-semibold tracking-tight text-white tabular-nums">
            {status.counts.channels}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {status.counts.activeSeries} active series · {status.counts.videos} uploaded
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-4">
          <div className="flex items-center justify-between text-zinc-400 text-xs font-medium">
            <span>Engine Uptime</span>
            <Activity className="w-4 h-4 text-violet-400" />
          </div>
          <div className="mt-2.5 text-2xl font-semibold tracking-tight text-white tabular-nums">
            {formatUptime(status.uptimeSeconds)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            TTS: {status.runtime.ttsProvider} · {status.runtime.videoFps} fps
          </div>
        </div>
      </div>

      {/* Main split: Quick Render + Bot Commands & Guilds */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleLaunch}
          className="lg:col-span-2 rounded-xl border border-zinc-800/80 bg-[#11151d] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#5865F2]" />
                Queue a Video Render
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Runs NiftBot’s real Playwright + FFmpeg pipeline to generate a 1080×1920 MP4 short.
              </p>
            </div>
            <a
              href="/studio/"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-zinc-400 hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              Open 3D Studio
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Video Style</span>
              <select
                value={selectedStyle}
                onChange={(e) => setSelectedStyle(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm text-white focus:border-[#5865F2] focus:outline-none"
              >
                {status.styles.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.group} — {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Target Channel (Optional)</span>
              <select
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm text-white focus:border-[#5865F2] focus:outline-none"
              >
                <option value="">Render locally (no channel)</option>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.platform})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {activeStyle && (
            <p className="text-xs text-zinc-400 rounded-lg border border-zinc-800/70 bg-[#0b0d12]/70 px-3 py-2 leading-relaxed">
              {activeStyle.brief}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Story Idea (AI Written via Gemini)</span>
              <input
                type="text"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                disabled={Boolean(presetFile)}
                placeholder="e.g. A quiet kid sneezes and stops time"
                className="w-full rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-[#5865F2] focus:outline-none disabled:opacity-50"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Or Use Built-in Story Script</span>
              <select
                value={presetFile}
                onChange={(e) => setPresetFile(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm text-white focus:border-[#5865F2] focus:outline-none"
              >
                <option value="">Write fresh story with AI</option>
                {stories.map((st) => (
                  <option key={st.file} value={st.file}>
                    {st.title} ({st.look})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-zinc-500 flex items-center gap-1.5">
              {status.runtime.chromiumReady ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Chromium renderer ready
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  Chromium renderer missing
                </>
              )}
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] disabled:opacity-50 px-4 py-2 text-sm font-medium text-white transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {submitting ? 'Queueing...' : 'Queue Render Job'}
            </button>
          </div>
        </form>

        {/* Slash Commands & Runtime Summary */}
        <div className="space-y-4">
          <div className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-5">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
              <Terminal className="w-4 h-4 text-[#5865F2]" />
              Discord Commands
            </h2>
            <div className="space-y-2.5">
              {status.commands.map((cmd) => (
                <div key={cmd.name} className="rounded-lg border border-zinc-800/60 bg-[#0b0d12]/70 px-3 py-2">
                  <div className="font-mono text-xs font-semibold text-[#8a94ff]">{cmd.name}</div>
                  <div className="text-xs text-zinc-400 mt-0.5">{cmd.description}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-5">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
              <Layers className="w-4 h-4 text-emerald-400" />
              Connected Servers
            </h2>
            {status.guilds.length === 0 ? (
              <p className="text-xs text-zinc-500 leading-relaxed">
                {status.botState === 'online'
                  ? 'Bot is online, but not invited to any servers yet.'
                  : 'Servers will appear here as soon as the bot logs into Discord.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {status.guilds.map((g) => (
                  <li key={g.id} className="flex items-center justify-between text-xs rounded-lg border border-zinc-800/60 bg-[#0b0d12]/70 px-3 py-2">
                    <span className="font-medium text-zinc-200 truncate">{g.name}</span>
                    <span className="text-zinc-500 inline-flex items-center gap-1 shrink-0">
                      <Users className="w-3 h-3" />
                      {g.memberCount}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
