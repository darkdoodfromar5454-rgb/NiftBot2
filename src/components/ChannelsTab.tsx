import { useState } from 'react'
import { Pause, Play, Plus, Trash2, Tv } from 'lucide-react'
import type { ChannelItem } from '../types'

interface ChannelsTabProps {
  channels: ChannelItem[]
  onAddChannel: (payload: {
    name: string
    platform: 'youtube' | 'tiktok'
    slot: number
    approval: boolean
    captions: 'word' | 'line'
    quality: 'standard' | 'high'
    daily: number
    hour: number
  }) => Promise<void>
  onDeleteChannel: (id: string) => Promise<void>
  onToggleSeries: (id: string) => Promise<void>
}

export function ChannelsTab({ channels, onAddChannel, onDeleteChannel, onToggleSeries }: ChannelsTabProps) {
  const [name, setName] = useState('')
  const [platform, setPlatform] = useState<'youtube' | 'tiktok'>('youtube')
  const [slot, setSlot] = useState(1)
  const [daily, setDaily] = useState(1)
  const [hour, setHour] = useState(18)
  const [approval, setApproval] = useState(true)
  const [quality, setQuality] = useState<'standard' | 'high'>('standard')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    try {
      await onAddChannel({
        name: name.trim(),
        platform,
        slot,
        approval,
        captions: 'word',
        quality,
        daily,
        hour,
      })
      setName('')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-5 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-white">Add Channel Profile</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            OAuth refresh tokens stay in environment secrets (e.g. <code className="text-zinc-300">YT_REFRESH_TOKEN_1</code>) matched by slot number.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Channel display name"
            className="rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-[#5865F2] focus:outline-none"
          />
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as 'youtube' | 'tiktok')}
            className="rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm text-white focus:border-[#5865F2] focus:outline-none"
          >
            <option value="youtube">YouTube Shorts</option>
            <option value="tiktok">TikTok</option>
          </select>
          <select
            value={quality}
            onChange={(e) => setQuality(e.target.value as 'standard' | 'high')}
            className="rounded-lg border border-zinc-800 bg-[#0b0d12] px-3 py-2 text-sm text-white focus:border-[#5865F2] focus:outline-none"
          >
            <option value="standard">Standard (30fps)</option>
            <option value="high">High (60fps)</option>
          </select>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              min={1}
              max={20}
              value={slot}
              onChange={(e) => setSlot(Number(e.target.value) || 1)}
              title="Token slot"
              placeholder="Slot"
              className="rounded-lg border border-zinc-800 bg-[#0b0d12] px-2.5 py-2 text-sm text-white focus:border-[#5865F2] focus:outline-none"
            />
            <input
              type="number"
              min={0}
              max={6}
              value={daily}
              onChange={(e) => setDaily(Number(e.target.value) || 0)}
              title="Videos per day"
              placeholder="/day"
              className="rounded-lg border border-zinc-800 bg-[#0b0d12] px-2.5 py-2 text-sm text-white focus:border-[#5865F2] focus:outline-none"
            />
            <input
              type="number"
              min={0}
              max={23}
              value={hour}
              onChange={(e) => setHour(Number(e.target.value) || 0)}
              title="Post hour (0-23)"
              placeholder="Hr"
              className="rounded-lg border border-zinc-800 bg-[#0b0d12] px-2.5 py-2 text-sm text-white focus:border-[#5865F2] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={approval}
              onChange={(e) => setApproval(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-900 accent-[#5865F2]"
            />
            Require manual approval before uploading
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Channel
          </button>
        </div>
      </form>

      {channels.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-[#11151d]/60 p-10 text-center">
          <Tv className="w-7 h-7 text-zinc-600 mx-auto mb-2" />
          <div className="text-sm text-zinc-300">No channels configured yet</div>
          <p className="text-xs text-zinc-500 mt-1">
            Add a YouTube or TikTok profile above, or configure channels right inside Discord with <code className="text-[#8a94ff]">/panel</code>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {channels.map((ch) => (
            <div key={ch.id} className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-white">{ch.name}</h3>
                    <span className="text-[11px] uppercase tracking-wider text-zinc-400">{ch.platform}</span>
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">
                    Slot {ch.slot} · {ch.daily}/day at {String(ch.hour).padStart(2, '0')}:00 · {ch.quality === 'high' ? '60fps' : '30fps'}
                  </div>
                </div>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded border ${
                    ch.connected
                      ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                      : 'text-zinc-400 bg-zinc-800/70 border-zinc-700'
                  }`}
                >
                  {ch.connected ? 'Token Ready' : 'Manual Export'}
                </span>
              </div>

              {ch.series && (
                <div className="rounded-lg border border-zinc-800 bg-[#0b0d12]/70 px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-200 truncate">
                      Series: {ch.series.title || ch.series.style || 'Active story'}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Part {ch.series.part || 1} · {ch.series.active ? 'Running' : 'Paused'}
                    </div>
                  </div>
                  <button
                    onClick={() => onToggleSeries(ch.id)}
                    className="inline-flex items-center gap-1 rounded border border-zinc-700 hover:border-zinc-500 px-2 py-1 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    {ch.series.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {ch.series.active ? 'Pause' : 'Resume'}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between pt-1 text-xs text-zinc-500">
                <span>{ch.approval ? 'Approval required' : 'Auto-publish enabled'}</span>
                <button
                  onClick={() => onDeleteChannel(ch.id)}
                  className="inline-flex items-center gap-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
