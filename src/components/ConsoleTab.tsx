import { useEffect, useRef, useState } from 'react'
import { Terminal } from 'lucide-react'
import type { LogEntry } from '../types'

interface ConsoleTabProps {
  logs: LogEntry[]
}

const LEVEL_COLORS: Record<LogEntry['level'], string> = {
  info: 'text-zinc-400',
  discord: 'text-[#8a94ff]',
  job: 'text-emerald-400',
  warn: 'text-amber-400',
  error: 'text-red-400',
}

export function ConsoleTab({ logs }: ConsoleTabProps) {
  const [filter, setFilter] = useState<'all' | LogEntry['level']>('all')
  const bottomRef = useRef<HTMLDivElement>(null)

  const filtered = filter === 'all' ? logs : logs.filter((l) => l.level === filter)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [filtered.length])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-[#5865F2]" />
          <h2 className="text-base font-semibold text-white">Live Runtime Logs</h2>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#11151d] p-1">
          {(['all', 'discord', 'job', 'warn', 'error'] as const).map((lvl) => (
            <button
              key={lvl}
              onClick={() => setFilter(lvl)}
              className={`px-2.5 py-1 text-xs rounded capitalize transition-colors cursor-pointer ${
                filter === lvl ? 'bg-[#5865F2] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800/80 bg-[#080a0f] p-4 font-mono text-xs h-[460px] overflow-y-auto space-y-1.5">
        {filtered.length === 0 ? (
          <div className="text-zinc-600">No log entries matching this filter yet.</div>
        ) : (
          filtered.map((entry) => (
            <div key={`${entry.id}-${entry.ts}`} className="flex gap-3 leading-relaxed">
              <span className="text-zinc-600 shrink-0 tabular-nums">
                {new Date(entry.ts).toLocaleTimeString()}
              </span>
              <span className={`uppercase font-semibold w-14 shrink-0 ${LEVEL_COLORS[entry.level]}`}>
                {entry.level}
              </span>
              <span className="text-zinc-200 break-words">{entry.message}</span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
