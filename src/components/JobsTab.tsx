import { useState } from 'react'
import { Check, Download, Film, Play, Trash2, X, XCircle } from 'lucide-react'
import type { JobItem } from '../types'

interface JobsTabProps {
  jobs: JobItem[]
  onCancel: (id: string) => Promise<void>
  onPublish: (id: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

const STATUS_STYLES: Record<JobItem['status'], string> = {
  queued: 'text-zinc-300 bg-zinc-800 border-zinc-700',
  writing: 'text-sky-300 bg-sky-500/10 border-sky-500/30',
  rendering: 'text-[#a5afff] bg-[#5865F2]/15 border-[#5865F2]/30',
  approval: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  publishing: 'text-violet-300 bg-violet-500/10 border-violet-500/30',
  done: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  failed: 'text-red-300 bg-red-500/10 border-red-500/30',
  cancelled: 'text-zinc-500 bg-zinc-900 border-zinc-800',
}

export function JobsTab({ jobs, onCancel, onPublish, onDelete }: JobsTabProps) {
  const [previewJob, setPreviewJob] = useState<JobItem | null>(null)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">Render Queue & Videos</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Track writing, headless Chromium rendering, approval, and publishing jobs.
          </p>
        </div>
        <span className="text-xs text-zinc-500 tabular-nums">{jobs.length} total job(s)</span>
      </div>

      {jobs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-[#11151d]/60 p-12 text-center">
          <Film className="w-8 h-8 text-zinc-600 mx-auto mb-3" />
          <h3 className="text-sm font-medium text-zinc-300">No video jobs queued yet</h3>
          <p className="text-xs text-zinc-500 mt-1">
            Use the Overview launcher or run <code className="text-[#8a94ff]">/create</code> in Discord to render your first short.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="rounded-xl border border-zinc-800/80 bg-[#11151d] p-4 flex flex-col sm:flex-row gap-4 sm:items-center justify-between"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                {job.thumbUrl ? (
                  <img
                    src={job.thumbUrl}
                    alt={job.title || job.id}
                    className="w-12 h-20 rounded-md object-cover border border-zinc-800 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-20 rounded-md border border-zinc-800 bg-[#0b0d12] flex items-center justify-center shrink-0">
                    <Film className="w-4 h-4 text-zinc-600" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-zinc-400">#{job.id}</span>
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded border capitalize ${STATUS_STYLES[job.status]}`}>
                      {job.status}
                    </span>
                    <span className="text-xs text-zinc-500">{job.styleName}</span>
                  </div>
                  <div className="text-sm font-medium text-white truncate mt-1">
                    {job.title || job.idea || 'Untitled short'}
                  </div>
                  <div className="text-xs text-zinc-500 mt-1 flex flex-wrap gap-3">
                    <span>{new Date(job.created).toLocaleString()}</span>
                    {job.seconds && <span>{job.seconds.toFixed(1)}s</span>}
                    {job.sfxCues > 0 && <span>{job.sfxCues} SFX cues</span>}
                  </div>

                  {['writing', 'rendering'].includes(job.status) && (
                    <div className="mt-2.5 max-w-xs">
                      <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full bg-[#5865F2] transition-all duration-300"
                          style={{ width: `${Math.max(job.status === 'writing' ? 12 : 18, job.progress || 0)}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-1 tabular-nums">{job.progress || 0}% complete</div>
                    </div>
                  )}

                  {job.error && (
                    <p className="text-xs text-red-400 mt-1.5 font-mono break-all">{job.error}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {job.videoUrl && (
                  <button
                    onClick={() => setPreviewJob(job)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 hover:border-zinc-500 bg-zinc-800/70 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Watch
                  </button>
                )}
                {job.status === 'approval' && (
                  <button
                    onClick={() => onPublish(job.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve
                  </button>
                )}
                {['queued', 'writing', 'rendering', 'approval'].includes(job.status) && (
                  <button
                    onClick={() => onCancel(job.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 hover:border-red-500/40 hover:text-red-300 px-3 py-1.5 text-xs text-zinc-400 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Cancel
                  </button>
                )}
                {['done', 'failed', 'cancelled'].includes(job.status) && (
                  <button
                    onClick={() => onDelete(job.id)}
                    className="rounded-lg border border-zinc-800 hover:border-red-500/40 hover:text-red-300 p-1.5 text-zinc-500 cursor-pointer"
                    title="Delete job"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Video preview modal */}
      {previewJob && previewJob.videoUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewJob(null)}
        >
          <div
            className="rounded-xl border border-zinc-800 bg-[#11151d] p-4 max-w-sm w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="truncate pr-2">
                <div className="text-sm font-semibold text-white truncate">{previewJob.title || `#${previewJob.id}`}</div>
                <div className="text-xs text-zinc-500">{previewJob.styleName}</div>
              </div>
              <button
                onClick={() => setPreviewJob(null)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video
              src={previewJob.videoUrl}
              controls
              autoPlay
              className="w-full aspect-[9/16] rounded-lg bg-black border border-zinc-800"
            />
            <div className="flex items-center justify-between gap-2">
              <a
                href={previewJob.videoUrl}
                download={`${previewJob.id}.mp4`}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] px-3 py-2 text-xs font-medium text-white"
              >
                <Download className="w-3.5 h-3.5" />
                Download MP4
              </a>
              {previewJob.noBgmUrl && (
                <a
                  href={previewJob.noBgmUrl}
                  download={`${previewJob.id}_no-bgm.mp4`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 hover:border-zinc-500 px-3 py-2 text-xs font-medium text-zinc-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  Clean No-BGM
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
