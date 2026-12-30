export type BotState = 'awaiting_credentials' | 'connecting' | 'online' | 'error' | 'stopped'

export interface SecretCheck {
  key: string
  label: string
  group: string
  required: boolean
  configured: boolean
  note: string
}

export interface GuildSummary {
  id: string
  name: string
  memberCount: number
  iconUrl: string | null
}

export interface StyleOption {
  key: string
  name: string
  group: string
  voice: string
  music: string
  look: string
  brief: string
}

export interface KeyStats {
  total?: number
  healthy?: number
  exhausted?: number
}

export interface StatusResponse {
  repoUrl: string
  botState: BotState
  botError: string | null
  limitedIntents?: boolean
  botTag: string | null
  botId: string | null
  botAvatarUrl: string | null
  connectedAt: string | null
  uptimeSeconds: number
  lastTick: string
  paused: boolean
  guilds: GuildSummary[]
  commands: Array<{ name: string; description: string }>
  counts: {
    guilds: number
    channels: number
    videos: number
    jobsTotal: number
    jobsActive: number
    jobsApproval: number
    jobsDone: number
    activeSeries: number
  }
  secrets: SecretCheck[]
  runtime: {
    node: string
    ttsProvider: string
    elevenlabsKeys: KeyStats
    geminiModel: string
    chromiumReady: boolean
    videoFps: number
    videoPreset: string
    dualExport: boolean
    bgmEnabled: boolean
    sfxEnabled: boolean
    autoComment: boolean
    tzName: string
    dataDir: string
    healthUrl: string
  }
  styles: StyleOption[]
  voices: string[]
  elevenlabsVoices: string[]
}

export interface JobItem {
  id: string
  status: 'queued' | 'writing' | 'rendering' | 'approval' | 'publishing' | 'done' | 'failed' | 'cancelled'
  progress: number
  style: string
  styleName: string
  idea: string
  title: string
  channels: string[]
  auto: boolean
  seconds: number | null
  sfxCues: number
  tries: number
  error: string | null
  results: Record<string, { ok: boolean; text: string; videoId?: string }>
  created: number
  videoUrl: string | null
  noBgmUrl: string | null
  thumbUrl: string | null
  storyPreview: string | null
}

export interface StoryPreset {
  file: string
  title: string
  look: string
  excerpt: string
  content: string
}

export interface ChannelItem {
  id: string
  name: string
  platform: 'youtube' | 'tiktok'
  slot: number
  approval: boolean
  captions: 'word' | 'line'
  quality: 'standard' | 'high'
  daily: number
  hour: number
  privacy?: string
  connected: boolean
  series: {
    active?: boolean
    title?: string
    part?: number
    style?: string
    [key: string]: unknown
  } | null
}

export interface LogEntry {
  id: number
  ts: string
  level: 'info' | 'warn' | 'error' | 'discord' | 'job'
  message: string
}
