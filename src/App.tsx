import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Bot,
  Clapperboard,
  ExternalLink,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Tv,
} from 'lucide-react'
import { OverviewTab } from './components/OverviewTab'
import { JobsTab } from './components/JobsTab'
import { ChannelsTab } from './components/ChannelsTab'
import { SetupTab } from './components/SetupTab'
import { ConsoleTab } from './components/ConsoleTab'
import type { ChannelItem, JobItem, LogEntry, StatusResponse, StoryPreset } from './types'

type TabKey = 'overview' | 'jobs' | 'channels' | 'setup' | 'console'

const STATE_BADGE: Record<StatusResponse['botState'], { label: string; dot: string; text: string }> = {
  online: { label: 'Live on Discord', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  connecting: { label: 'Connecting…', dot: 'bg-sky-400 animate-pulse', text: 'text-sky-300' },
  awaiting_credentials: { label: 'Awaiting Secrets', dot: 'bg-amber-400', text: 'text-amber-300' },
  error: { label: 'Error', dot: 'bg-red-400', text: 'text-red-300' },
  stopped: { label: 'Stopped', dot: 'bg-zinc-500', text: 'text-zinc-400' },
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('overview')
  const [status, setStatus] = useState<StatusResponse | null>(null)
  const [jobs, setJobs] = useState<JobItem[]>([])
  const [channels, setChannels] = useState<ChannelItem[]>([])
  const [stories, setStories] = useState<StoryPreset[]>([])
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [toast, setToast] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState(false)

  const notify = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200)
  }

  const refreshAll = useCallback(async () => {
    try {
      const [sRes, jRes, cRes] = await Promise.all([
        fetch('/api/status'),
        fetch('/api/jobs'),
        fetch('/api/channels'),
      ])
      if (sRes.ok) setStatus(await sRes.json())
      if (jRes.ok) setJobs((await jRes.json()).jobs || [])
      if (cRes.ok) setChannels((await cRes.json()).channels || [])
    } catch {
      // retry next poll
    }
  }, [])

  useEffect(() => {
    refreshAll()
    fetch('/api/stories')
      .then((r) => (r.ok ? r.json() : { stories: [] }))
      .then((d) => setStories(d.stories || []))
      .catch(() => {})
    fetch('/api/logs')
      .then((r) => (r.ok ? r.json() : { logs: [] }))
      .then((d) => setLogs(d.logs || []))
      .catch(() => {})

    const interval = setInterval(refreshAll, 4000)
    const es = new EventSource('/api/logs/stream')
    es.onmessage = (ev) => {
      try {
        const entry = JSON.parse(ev.data) as LogEntry
        setLogs((prev) => {
          if (entry.id && prev.some((p) => p.id === entry.id)) return prev
          const next = [...prev, entry]
          return next.length > 250 ? next.slice(-250) : next
        })
      } catch {
        // ignore malformed chunk
      }
    }
    return () => {
      clearInterval(interval)
      es.close()
    }
  }, [refreshAll])

  const sendControl = async (action: 'start' | 'stop' | 'restart' | 'pause' | 'resume' | 'tick') => {
    setBusyAction(true)
    try {
      const res = await fetch('/api/bot/control', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = await res.json().catch(() => ({}))
      if (data.message) notify(data.message)
      else if (action === 'restart' || action === 'start') notify('Bot connection refreshed.')
      else if (action === 'pause') notify('Scheduler paused.')
      else if (action === 'resume') notify('Scheduler resumed.')
      await refreshAll()
    } finally {
      setBusyAction(false)
    }
  }

  const createJob = async (payload: { style: string; idea?: string; channelId?: string; storyText?: string }) => {
    const res = await fetch('/api/jobs', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (res.ok) {
      notify('Video job added to render queue.')
      await refreshAll()
    } else {
      const err = await res.json().catch(() => ({}))
      notify(err.error || 'Could not queue job.')
    }
  }

  const cancelJob = async (id: string) => {
    const res = await fetch(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST' })
    if (res.ok) {
      notify(`Cancelled job #${id}.`)
      await refreshAll()
    }
  }

  const publishJob = async (id: string) => {
    const res = await fetch(`/api/jobs/${encodeURIComponent(id)}/publish`, { method: 'POST' })
    if (res.ok) {
      notify(`Approved job #${id} for publishing.`)
      await refreshAll()
    }
  }

  const deleteJob = async (id: string) => {
    const res = await fetch(`/api/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (res.ok) await refreshAll()
  }

  const addChannel = async (payload: {
    name: string
    platform: 'youtube' | 'tiktok'
    slot: number
    approval: boolean
    captions: 'word' | 'line'
    quality: 'standard' | 'high'
    daily: number
    hour: number
  }) => {
    const res = await fetch('/api/channels', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (res.ok) {
      notify(`Added channel "${payload.name}".`)
      await refreshAll()
    }
  }

  const deleteChannel = async (id: string) => {
    const res = await fetch(`/api/channels/${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (res.ok) await refreshAll()
  }

  const toggleSeries = async (id: string) => {
    const res = await fetch(`/api/channels/${encodeURIComponent(id)}/toggle-series`, { method: 'POST' })
    if (res.ok) await refreshAll()
  }

  const badge = status ? STATE_BADGE[status.botState] : STATE_BADGE.connecting

  const navItems: Array<{ key: TabKey; label: string; icon: typeof Activity; count?: number }> = [
    { key: 'overview', label: 'Overview', icon: Activity },
    { key: 'jobs', label: 'Jobs & Videos', icon: Clapperboard, count: status?.counts.jobsActive || undefined },
    { key: 'channels', label: 'Channels', icon: Tv, count: status?.counts.channels || undefined },
    { key: 'setup', label: 'Setup & Secrets', icon: ShieldCheck },
    { key: 'console', label: 'Live Console', icon: Terminal },
  ]

  return (
    <div className="min-h-screen bg-[#0b0d12] text-zinc-100 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-60 lg:min-h-screen border-b lg:border-b-0 lg:border-r border-zinc-800/80 bg-[#0e1118] flex flex-col">
        <div className="px-4 py-4 flex items-center justify-between lg:justify-start gap-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#5865F2] flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white leading-tight">NiftBot</div>
              <div className="text-[11px] text-zinc-500 leading-tight">Discord Studio</div>
            </div>
          </div>
          <div className={`lg:hidden inline-flex items-center gap-1.5 text-xs ${badge.text}`}>
            <span className={`w-2 h-2 rounded-full ${badge.dot}`} />
            {badge.label}
          </div>
        </div>

        <nav className="p-2 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible flex-1">
          {navItems.map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                tab === key
                  ? 'bg-[#5865F2]/15 text-white border border-[#5865F2]/30'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </span>
              {count !== undefined && count > 0 && (
                <span className="text-[11px] tabular-nums text-zinc-300 bg-zinc-800 px-1.5 py-0.5 rounded">
                  {count}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="hidden lg:block p-3 border-t border-zinc-800/80 space-y-2">
          <a
            href={status?.repoUrl || 'https://github.com/darkdoodfromar5454-rgb/NiftBot'}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between text-xs text-zinc-400 hover:text-white px-2 py-1.5 rounded-lg hover:bg-zinc-800/50 transition-colors"
          >
            <span>darkdoodfromar5454-rgb/NiftBot</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-[#0b0d12]/90 backdrop-blur px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-sm font-semibold text-white capitalize">
              {navItems.find((n) => n.key === tab)?.label}
            </h1>
            <span className={`hidden lg:inline-flex items-center gap-1.5 text-xs ${badge.text}`}>
              <span className={`w-2 h-2 rounded-full ${badge.dot}`} />
              {badge.label}
              {status?.botTag ? ` · ${status.botTag}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {status && (
              <button
                onClick={() => sendControl(status.paused ? 'resume' : 'pause')}
                disabled={busyAction}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 hover:border-zinc-600 bg-[#11151d] px-3 py-1.5 text-xs text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                {status.paused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
                {status.paused ? 'Resume Auto' : 'Pause Auto'}
              </button>
            )}
            <button
              onClick={() => sendControl('restart')}
              disabled={busyAction}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction ? 'animate-spin' : ''}`} />
              {status?.botState === 'online' ? 'Reconnect Bot' : 'Connect Bot'}
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 max-w-6xl w-full mx-auto flex-1">
          {!status ? (
            <div className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-8 text-center text-sm text-zinc-400">
              Loading NiftBot runtime status…
            </div>
          ) : tab === 'overview' ? (
            <OverviewTab
              status={status}
              stories={stories}
              channels={channels}
              onCreateJob={createJob}
              onNavigate={setTab}
            />
          ) : tab === 'jobs' ? (
            <JobsTab
              jobs={jobs}
              onCancel={cancelJob}
              onPublish={publishJob}
              onDelete={deleteJob}
            />
          ) : tab === 'channels' ? (
            <ChannelsTab
              channels={channels}
              onAddChannel={addChannel}
              onDeleteChannel={deleteChannel}
              onToggleSeries={toggleSeries}
            />
          ) : tab === 'setup' ? (
            <SetupTab status={status} />
          ) : (
            <ConsoleTab logs={logs} />
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-lg border border-zinc-700 bg-[#181d28] px-4 py-2.5 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  )
}
