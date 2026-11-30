export type Tone = "good" | "neutral" | "warn" | "bad" | "info"

export interface Session {
  signedIn: boolean
  demo: boolean
  connected: boolean
  configured: boolean
  demoAvailable: boolean
  timeZone: string
  profile: { name: string | null; givenName: string | null; email: string | null; picture: string | null } | null
}

export interface Driver {
  key: "hrv" | "rhr" | "sleep" | "resp" | "temp"
  value: number | null
  unit: string
  baseline: number | null
  delta: number | null
  deltaPct?: number | null
  z?: number | null
  tone: Tone
}

export interface Today {
  date: string
  isToday: boolean
  scores: {
    recovery: number | null
    sleep: number | null
    effort: number | null
    energy: number | null
    stress: { level: number; band: "low" | "moderate" | "high" } | null
  }
  verdict: "push" | "maintain" | "recover" | "unknown"
  effortTarget: [number, number]
  drivers: Driver[]
  totals: { steps: number; zoneMinutes: number; activeKcal: number; distanceKm: number }
}

export interface Signal {
  key: "illness" | "hrvDown" | "hrvUp" | "sleepDebt" | "overload" | "detraining" | "irregular" | "spo2"
  tone: Tone
  [k: string]: unknown
}

export interface Stage {
  kind: "deep" | "rem" | "light" | "awake" | "unknown"
  start: string
  end: string
}

export interface NightRow {
  date: string
  asleep: number | null
  awake?: number
  deep?: number
  rem?: number
  light?: number
  efficiency?: number
  score?: number | null
  bed?: string
  wake?: string
}

export type Range = [number, number] | null
export type ClockStatus = "later" | "earlier" | "usual" | "unknown"

export interface Sleep {
  lastNight: {
    date: string
    start: string
    end: string
    asleep: number
    awake: number
    efficiency: number
    score: number | null
    stageMinutes: { deep: number; rem: number; light: number; awake: number }
    stages: Stage[]
  } | null
  typical: { deep: Range; rem: Range; light: Range; awake: Range; asleep: Range; efficiency: Range }
  bedStatus: ClockStatus | null
  wakeStatus: ClockStatus | null
  bank14: number
  debt7: number
  debtNights: number
  consistency: number | null
  avgBed: string | null
  avgWake: string | null
  avgAsleep: number | null
  suggestedBedtime: string | null
  nights: NightRow[]
}

export interface Trend {
  key: "hrv" | "rhr" | "resp" | "spo2" | "temp"
  unit: string
  better: "up" | "down" | "stable"
  points: [string, number | null][]
  mean: number | null
  lo: number | null
  hi: number | null
  latest: number | null
  last7: number | null
  prev7: number | null
}

export interface LoadDay {
  date: string
  effort: number | null
  recovery: number | null
  sleep: number | null
  steps: number | null
  azm: number | null
  kcal: number | null
}

export interface Load {
  days: LoadDay[]
  acwr: number | null
  acute: number
  chronic: number
  weekAzm: number
  weekAzmGoal: number
  weekDaysElapsed: number
  steps7: number | null
  azm7: number | null
  recoveryAvg: number | null
  greenDays: number
  redDays: number
}

export interface WorkoutItem {
  id: string
  title: string
  type: string | null
  start: string
  minutes: number
  distanceKm: number | null
  pace: string | null
  kcal: number | null
  avgHr: number | null
  maxHr: number | null
  zones: { light: number; moderate: number; vigorous: number; peak: number } | null
}

export interface Pattern {
  key: "sleepHrv" | "earlyBed" | "effortRecovery" | "stepsEfficiency" | "activeSleep" | "socialJetlag"
  unit: string
  a: number
  b: number
  nA: number
  nB: number
  delta: number
  pct: number | null
}

export interface AgeFactor {
  key: string
  core: boolean
  measured: boolean
  value: number | null
  expected: number | null
  weight: number
  hazardRatio: number
  years: number
}

export type Age =
  | { status: "needsBirthDate" }
  | { status: "notEnoughData" }
  | { status: "ok"; chronological: number; biological: number; delta: number; change: number | null; trend: "improved" | "stable" | "deteriorated" | null; validWeeks: number; sex: string | null; history: [string, number | null][]; factors: AgeFactor[] }

export interface SyncState {
  status: "idle" | "running" | "failed" | "never"
  backfilled: boolean
  lastSuccessAt?: string | null
  lastAttemptAt?: string | null
  error?: string | null
  partialFailures?: string[]
}

export interface StripDay {
  date: string
  recovery: number | null
  sleep: number | null
  effort: number | null
  asleep: number | null
  hasData: boolean
}

export interface Settings {
  locale: "fr" | "en"
  clock: "24h" | "12h"
  distanceUnit: "km" | "mi"
  goalSleepMin: number
  goalBedtime: string | null
  goalSteps: number
  goalZoneMinutes: number
}

export interface Dashboard {
  empty: boolean
  range: number
  date: string
  latest: string | null
  strip: StripDay[]
  settings: Settings
  today: Today
  signals: Signal[]
  sleep: Sleep
  trends: Trend[]
  load: Load
  workouts: { items: WorkoutItem[]; count: number; minutes: number }
  patterns: Pattern[]
  age: Age
  goals: { steps: number; zoneMinutes: number; sleepMinutes: number }
  coverage: { days: number; nights: number; first: string | null }
  sync: SyncState
  demo: boolean
  generatedAt: string
  devices: string[]
}

export interface McpToken {
  id: string
  preview: string
  label: string | null
  createdAt: string
  lastUsedAt: string | null
}

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "same-origin", cache: "no-cache", ...init, headers: { "content-type": "application/json", ...init?.headers } })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new HttpError(res.status, (body as { error?: string }).error ?? res.statusText)
  }
  return (await res.json()) as T
}

export const api = {
  session: () => request<Session>("/api/auth/session"),
  dashboard: (range: number, date: string | null) => request<Dashboard>(`/api/dashboard?range=${range}${date ? `&date=${date}` : ""}`),
  settings: () => request<Settings>("/api/settings"),
  saveSettings: (body: Partial<Settings>) => request<Settings>("/api/settings", { method: "PATCH", body: JSON.stringify(body) }),
  mcpTokens: () => request<{ tokens: McpToken[] }>("/api/auth/mcp-token"),
  mintToken: (label: string) => request<{ token: string; url: string }>("/api/auth/mcp-token", { method: "POST", body: JSON.stringify({ label }) }),
  revokeToken: (id: string) => request<{ ok: true }>(`/api/auth/mcp-token?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
  deleteAccount: () => request<{ ok: true }>("/api/account", { method: "DELETE" }),
  sync: () => request<SyncState>("/api/sync", { method: "POST" }),
  signOut: () => request<{ ok: true }>("/api/auth/signout", { method: "POST" }),
  demo: () => request<{ ok: true }>("/api/auth/demo", { method: "POST" }),
  profile: () => request<{ birthDate: string | null; sex: "male" | "female" | null }>("/api/profile"),
  saveProfile: (body: { birthDate?: string | null; sex?: "male" | "female" | null }) =>
    request<{ birthDate: string | null; sex: "male" | "female" | null }>("/api/profile", { method: "PATCH", body: JSON.stringify(body) }),
}
