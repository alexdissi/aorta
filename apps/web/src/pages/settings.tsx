import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { BedDouble, Check, Footprints, Minus, Moon, Plus, Zap } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { AlertDialog, AlertDialogClose, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogPopup, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { DateField } from "@/components/date-field"
import { Input } from "@/components/ui/input"
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control"
import { Spinner } from "@/components/ui/spinner"
import { toastManager } from "@/components/ui/toast"
import { useI18n } from "@/i18n"
import { api, type Dashboard, type Session, type Settings as S } from "@/lib/api"
import { Link } from "@/lib/router"
import { useTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"

const SLEEP = "var(--color-sleep)"
const EFFORT = "var(--color-brand-2)"

function Block({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8 border-t pt-8 pb-14">
      <div className="mb-6">
        <h2 className="font-semibold text-[17px] tracking-[-0.01em]">{title}</h2>
        {hint && <p className="mt-1 max-w-[60ch] text-muted-foreground text-sm">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

function Choice<T extends string>({ value, options, onChange }: { value: T | null; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <SegmentedControl>
      {options.map((o) => (
        <SegmentedControlItem key={o.value} data-pressed={value === o.value ? "" : undefined} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

function Stepper({ onStep, label }: { onStep: (dir: -1 | 1) => void; label: string }) {
  return (
    <div className="flex gap-1.5">
      {([-1, 1] as const).map((d) => (
        <button
          key={d}
          type="button"
          aria-label={`${label} ${d < 0 ? "−" : "+"}`}
          onClick={() => onStep(d)}
          className="grid size-9 place-items-center rounded-full border bg-ink/[0.03] text-foreground/80 transition-colors hover:bg-ink/[0.08] active:scale-95"
        >
          {d < 0 ? <Minus className="size-4" /> : <Plus className="size-4" />}
        </button>
      ))}
    </div>
  )
}

function GoalTile({
  icon: Icon,
  color,
  label,
  value,
  display,
  min,
  max,
  step,
  presets,
  avg,
  affects,
  onChange,
}: {
  icon: typeof Moon
  color: string
  label: string
  value: number
  display: (v: number) => ReactNode
  min: number
  max: number
  step: number
  presets: { v: number; label: string }[]
  avg?: ReactNode
  affects: string
  onChange: (v: number) => void
}) {
  const pct = ((value - min) / (max - min)) * 100
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step))
  return (
    <div className="flex flex-col rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <Icon className="size-[18px] text-muted-foreground" strokeWidth={1.75} />
        <span className="font-medium text-[15px]">{label}</span>
      </div>
      <div className="mt-5 flex items-end justify-between gap-4">
        <div className="display text-[52px]">
          {display(value)}
        </div>
        <Stepper label={label} onStep={(d) => onChange(clamp(value + d * step))} />
      </div>
      <input
        type="range"
        className="goal mt-6 w-full"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ["--goal" as string]: color, background: `linear-gradient(to right, ${color} ${pct}%, color-mix(in srgb, var(--color-ink) 8%, transparent) ${pct}%)` }}
      />
      <div className="mt-4 flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button
            key={p.v}
            type="button"
            onClick={() => onChange(p.v)}
            className={cn("num rounded-full border px-2.5 py-1 text-xs transition-colors", value === p.v ? "border-transparent bg-ink/[0.12] text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="mt-auto pt-5 text-xs">
        {avg && <div className="text-foreground/75">{avg}</div>}
        <div className="mt-0.5 text-muted-foreground">{affects}</div>
      </div>
    </div>
  )
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number)
  return h * 60 + m
}
const toHHMM = (m: number) => {
  const x = ((m % 1440) + 1440) % 1440
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`
}

function BedtimeTile({ bedtime, wake, onChange }: { bedtime: string | null; wake: string | null; onChange: (v: string | null) => void }) {
  const { t, f } = useI18n()
  const start = 18 * 60
  const span = 18 * 60
  const pos = (hhmm: string) => (((toMin(hhmm) - start + 1440) % 1440) / span) * 100
  const len = bedtime && wake ? (toMin(wake) - toMin(bedtime) + 1440) % 1440 : null
  const hours = [18, 21, 0, 3, 6, 9, 12]
  return (
    <div className="flex flex-col rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <BedDouble className="size-[18px] text-muted-foreground" strokeWidth={1.75} />
        <span className="font-medium text-[15px]">{t.settings.bedtimeGoal}</span>
        {bedtime && (
          <button type="button" onClick={() => onChange(null)} className="ml-auto text-muted-foreground text-xs hover:text-foreground">
            {t.settings.bedtimeNone}
          </button>
        )}
      </div>
      {bedtime ? (
        <>
          <div className="mt-5 flex items-end justify-between gap-4">
            <span className="display text-[52px]">{f.clock(bedtime)}</span>
            <Stepper label={t.settings.bedtimeGoal} onStep={(d) => onChange(toHHMM(toMin(bedtime) + d * 15))} />
          </div>
          <div className="mt-6">
            <div className="relative h-9 rounded-xl bg-ink/[0.04]">
              {wake && (
                <div
                  className="absolute inset-y-1.5 rounded-lg bg-[var(--color-sleep)]/25 ring-1 ring-[var(--color-sleep)]/50 ring-inset"
                  style={{ left: `${pos(bedtime)}%`, width: `${(((toMin(wake) - toMin(bedtime) + 1440) % 1440) / span) * 100}%` }}
                />
              )}
              <div className="absolute inset-y-0 w-0.5 bg-[var(--color-sleep)]" style={{ left: `${pos(bedtime)}%` }} />
              <input
                type="range"
                aria-label={t.settings.bedtimeGoal}
                min={0}
                max={span - 15}
                step={15}
                value={(toMin(bedtime) - start + 1440) % 1440}
                onChange={(e) => onChange(toHHMM(start + Number(e.target.value)))}
                className="absolute inset-0 w-full cursor-ew-resize opacity-0"
              />
            </div>
            <div className="num mt-2 flex justify-between text-[10px] text-muted-foreground">
              {hours.map((h) => (
                <span key={h}>{f.clock(`${String(h).padStart(2, "0")}:00`)}</span>
              ))}
            </div>
          </div>
          <div className="mt-auto pt-5 text-xs">
            <div className="text-foreground/75">
              {t.settings.sleepWindow}
              {len != null && ` · ${t.settings.windowLength(f.dur(len))}`}
              {wake && ` · ${t.settings.avgWake(f.clock(wake))}`}
            </div>
            <div className="mt-0.5 text-muted-foreground">{t.settings.affects.bedtime}</div>
          </div>
        </>
      ) : (
        <div className="mt-5 flex flex-1 flex-col justify-between gap-5">
          <p className="max-w-[44ch] text-muted-foreground text-sm leading-relaxed">{t.settings.noBedtime}</p>
          <Button variant="outline" className="self-start" onClick={() => onChange("23:00")}>
            {t.settings.setBedtime}
          </Button>
        </div>
      )}
    </div>
  )
}

function useAutosave(server: S | undefined) {
  const qc = useQueryClient()
  const { setPrefs } = useI18n()
  const [draft, setDraft] = useState<S | undefined>(server)
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle")
  const pending = useRef<Partial<S>>({})
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (server && Object.keys(pending.current).length === 0) setDraft(server)
  }, [server])
  const flush = async () => {
    const body = pending.current
    pending.current = {}
    setState("saving")
    try {
      const s = await api.saveSettings(body)
      qc.setQueryData(["settings"], s)
      setPrefs({ locale: s.locale, clock: s.clock, distance: s.distanceUnit })
      qc.invalidateQueries({ queryKey: ["dashboard"] })
      setState("saved")
      window.setTimeout(() => setState((x) => (x === "saved" ? "idle" : x)), 1800)
    } catch (e) {
      setState("idle")
      toastManager.add({ title: (e as Error).message, type: "error" })
    }
  }
  const set = (p: Partial<S>, immediate = false) => {
    setDraft((d) => (d ? { ...d, ...p } : d))
    pending.current = { ...pending.current, ...p }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, immediate ? 0 : 450)
  }
  return { draft, set, state }
}

export default function Settings({ d, session }: { d?: Dashboard; session: Session }) {
  const { t, f, ago } = useI18n()
  const [theme, setTheme] = useTheme()
  const qc = useQueryClient()
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings })
  const profile = useQuery({ queryKey: ["profile"], queryFn: api.profile })
  const { draft: s, set, state } = useAutosave(settings.data)
  const demo = session.demo
  const name = session.profile?.name ?? session.profile?.givenName ?? ""

  const saveProfile = useMutation({
    mutationFn: api.saveProfile,
    onSuccess: (p) => {
      qc.setQueryData(["profile"], p)
      qc.invalidateQueries({ queryKey: ["dashboard"] })
    },
    onError: (e) => toastManager.add({ title: (e as Error).message, type: "error" }),
  })
  const sync = useMutation({ mutationFn: api.sync, onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }) })
  const signOut = async () => {
    await api.signOut().catch(() => null)
    qc.clear()
    localStorage.removeItem("pulse-cache-v2")
    window.location.replace("/")
  }
  const del = useMutation({
    mutationFn: api.deleteAccount,
    onSuccess: () => {
      qc.clear()
      localStorage.removeItem("pulse-cache-v2")
      window.location.replace("/")
    },
    onError: (e) => toastManager.add({ title: (e as Error).message, type: "error" }),
  })

  const p = profile.data
  const age = p?.birthDate ? Math.floor((Date.now() - new Date(p.birthDate).getTime()) / (365.2425 * 864e5)) : null

  return (
    <div className="animate-in">
      <div className="flex flex-wrap items-center gap-5 pb-10">
        <Avatar className="size-16">
          {session.profile?.picture && <AvatarImage src={session.profile.picture} referrerPolicy="no-referrer" />}
          <AvatarFallback className="text-xl">{name.slice(0, 1).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <h1 className="font-semibold text-[32px] tracking-[-0.025em]">{name || t.nav.settings}</h1>
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-muted-foreground text-sm">
            {session.profile?.email && <span>{session.profile.email}</span>}
            {d?.coverage.first && <span>{t.settings.member(f.shortDay(d.coverage.first))}</span>}
            {demo && <span>{t.common.demo}</span>}
          </div>
        </div>
        <div className="flex h-6 items-center gap-1.5 text-muted-foreground text-xs" aria-live="polite">
          {state === "saving" && (
            <>
              <Spinner className="size-3.5" /> {t.settings.saving}
            </>
          )}
          {state === "saved" && (
            <>
              <Check className="size-3.5 text-[var(--color-good)]" /> {t.settings.savedInline}
            </>
          )}
        </div>
      </div>

      <Block id="goals" title={t.settings.goals} hint={t.settings.intro}>
        {s ? (
          <div className="grid gap-4 md:grid-cols-2">
            <GoalTile
              icon={Moon}
              color={SLEEP}
              label={t.settings.sleepGoal}
              value={s.goalSleepMin}
              display={(v) => f.dur(v)}
              min={360}
              max={600}
              step={15}
              presets={[420, 450, 480, 510].map((v) => ({ v, label: f.dur(v) }))}
              avg={d?.sleep.avgAsleep != null ? `${t.settings.yourAvg(f.dur(d.sleep.avgAsleep))} ${t.settings.avg14Nights}` : undefined}
              affects={t.settings.affects.sleep}
              onChange={(v) => set({ goalSleepMin: v })}
            />
            <BedtimeTile bedtime={s.goalBedtime} wake={d?.sleep.avgWake ?? null} onChange={(v) => set({ goalBedtime: v }, true)} />
            <GoalTile
              icon={Footprints}
              color={EFFORT}
              label={t.settings.stepsGoal}
              value={s.goalSteps}
              display={(v) => f.n0(v)}
              min={2000}
              max={20000}
              step={500}
              presets={[6000, 8000, 10000, 12000].map((v) => ({ v, label: f.n0(v) }))}
              avg={d?.load.steps7 != null ? `${t.settings.yourAvg(f.n0(d.load.steps7))} ${t.settings.avg7Days}` : undefined}
              affects={t.settings.affects.steps}
              onChange={(v) => set({ goalSteps: v })}
            />
            <GoalTile
              icon={Zap}
              color={EFFORT}
              label={t.settings.zoneGoal}
              value={s.goalZoneMinutes}
              display={(v) => `${v} min`}
              min={5}
              max={90}
              step={1}
              presets={[15, 22, 30, 45].map((v) => ({ v, label: `${v} min` }))}
              avg={d?.load.azm7 != null ? `${t.settings.yourAvg(`${f.n0(d.load.azm7)} min`)} ${t.settings.avg7Days}` : undefined}
              affects={`${t.settings.affects.zone} · ${t.settings.who}`}
              onChange={(v) => set({ goalZoneMinutes: v })}
            />
          </div>
        ) : (
          <Spinner />
        )}
      </Block>

      <Block id="profile" title={t.settings.profile} hint={t.settings.profileHint}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border bg-card p-5 sm:p-6">
            <div className="font-medium text-[15px]">{t.settings.birthDate}</div>
            <div className="mt-4 flex flex-wrap items-center gap-5">
              <DateField value={p?.birthDate ?? null} placeholder={t.settings.unset} onChange={(v) => saveProfile.mutate({ birthDate: v })} />
              {age != null && <span className="display text-[56px]">{t.settings.age(age)}</span>}
            </div>
            <p className="mt-4 text-muted-foreground text-xs">{t.settings.ageHint}</p>
          </div>
          <div className="flex flex-col rounded-2xl border bg-card p-5 sm:p-6">
            <div className="font-medium text-[15px]">{t.settings.sex}</div>
            <div className="mt-4">
              <Choice
                value={p?.sex ?? null}
                options={[
                  { value: "male", label: t.settings.male },
                  { value: "female", label: t.settings.female },
                ]}
                onChange={(v) => saveProfile.mutate({ sex: v })}
              />
            </div>
            <Link to="/longevity" className="mt-auto pt-4 text-muted-foreground text-xs hover:text-foreground">
              {t.longevity.age} →
            </Link>
          </div>
        </div>
      </Block>

      <Block id="language" title={t.settings.language}>
        {s && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: t.settings.theme,
                preview: (
                  <span className="flex gap-1.5 pt-1.5">
                    {(["light", "dark"] as const).map((m) => (
                      <span key={m} className={cn("h-7 w-11 rounded-md border", m === "light" ? "bg-[#f7f5f3]" : "bg-[#0c0b0d]")}>
                        <span className={cn("m-1.5 block h-1.5 w-5 rounded-full", m === "light" ? "bg-[#17151a]/70" : "bg-white/70")} />
                      </span>
                    ))}
                  </span>
                ),
                control: (
                  <Choice
                    value={theme}
                    options={[
                      { value: "system", label: t.settings.themeSystem },
                      { value: "light", label: t.settings.themeLight },
                      { value: "dark", label: t.settings.themeDark },
                    ]}
                    onChange={setTheme}
                  />
                ),
              },
              {
                label: t.settings.lang,
                preview: s.locale === "fr" ? "Français" : "English",
                control: (
                  <Choice
                    value={s.locale}
                    options={[
                      { value: "fr", label: "Français" },
                      { value: "en", label: "English" },
                    ]}
                    onChange={(v) => set({ locale: v }, true)}
                  />
                ),
              },
              {
                label: t.settings.clock,
                preview: f.clock("23:30"),
                control: (
                  <Choice
                    value={s.clock}
                    options={[
                      { value: "24h", label: "24 h" },
                      { value: "12h", label: "12 h" },
                    ]}
                    onChange={(v) => set({ clock: v }, true)}
                  />
                ),
              },
              {
                label: t.settings.distance,
                preview: f.distance(10),
                control: (
                  <Choice
                    value={s.distanceUnit}
                    options={[
                      { value: "km", label: "km" },
                      { value: "mi", label: "mi" },
                    ]}
                    onChange={(v) => set({ distanceUnit: v }, true)}
                  />
                ),
              },
            ].map((x) => (
              <div key={x.label} className="rounded-2xl border bg-card p-5">
                <div className="text-muted-foreground text-[13px]">{x.label}</div>
                <div className="num mt-2 font-medium text-[22px] tracking-[-0.02em]">{x.preview}</div>
                <div className="mt-4">{x.control}</div>
              </div>
            ))}
          </div>
        )}
      </Block>

      <AiLinks />

      <Block id="account" title={t.settings.account}>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border bg-card p-5">
            <div className="text-muted-foreground text-[13px]">{t.settings.lastSync}</div>
            <div className="mt-1.5 font-medium text-lg">{ago(d?.sync.lastSuccessAt)}</div>
            {d?.sync.error && <div className="mt-1 text-[var(--color-mid)] text-xs">{d.sync.error}</div>}
            <Button className="mt-4" variant="outline" size="sm" onClick={() => sync.mutate()} disabled={demo || d?.sync.status === "running"} loading={sync.isPending}>
              {t.settings.forceSync}
            </Button>
          </div>
          <div className="rounded-2xl border bg-card p-5">
            <div className="text-muted-foreground text-[13px]">{t.settings.history}</div>
            <div className="num mt-1.5 font-medium text-lg">{d ? t.settings.historyValue(d.coverage.days, d.coverage.nights) : "—"}</div>
          </div>
          <div className="rounded-2xl border bg-card p-5">
            <div className="text-muted-foreground text-[13px]">{t.settings.devices}</div>
            <div className="mt-1.5 font-medium text-lg">{d?.devices.length ? d.devices.join(", ") : "—"}</div>
            {!d?.devices.length && <div className="mt-1 text-muted-foreground text-xs">{t.settings.noDevices}</div>}
          </div>
        </div>

        <div className="mt-8 rounded-2xl border border-[var(--color-low)]/25">
          <div className="border-[var(--color-low)]/20 border-b px-5 py-3 font-medium text-[var(--color-low)] text-sm">{t.settings.danger}</div>
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <div className="text-[15px]">{t.settings.signOut}</div>
              <div className="text-muted-foreground text-xs">{t.settings.signOutHint}</div>
            </div>
            <Button variant="outline" size="sm" onClick={signOut}>
              {t.settings.signOut}
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border-[var(--color-low)]/20 border-t px-5 py-4">
            <div>
              <div className="text-[15px]">{t.settings.delete}</div>
              <div className="max-w-[56ch] text-muted-foreground text-xs">{demo ? t.settings.demoLocked : t.settings.deleteHint}</div>
            </div>
            <AlertDialog>
              <AlertDialogTrigger render={<Button variant="destructive-outline" size="sm" disabled={demo} />}>{t.settings.delete}</AlertDialogTrigger>
              <AlertDialogPopup>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t.settings.deleteConfirmTitle}</AlertDialogTitle>
                  <AlertDialogDescription>{t.settings.deleteConfirmBody}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogClose render={<Button variant="ghost" />}>{t.settings.cancel}</AlertDialogClose>
                  <Button variant="destructive" onClick={() => del.mutate()} loading={del.isPending}>
                    {t.settings.confirmDelete}
                  </Button>
                </AlertDialogFooter>
              </AlertDialogPopup>
            </AlertDialog>
          </div>
        </div>
      </Block>
    </div>
  )
}

function AiLinks() {
  const { t, f } = useI18n()
  const qc = useQueryClient()
  const tokens = useQuery({ queryKey: ["mcp-tokens"], queryFn: api.mcpTokens })
  const [label, setLabel] = useState("")
  const [fresh, setFresh] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [armed, setArmed] = useState<string | null>(null)
  const [tab, setTab] = useState<"claude" | "chatgpt" | "gemini" | "terminal">("claude")
  const mint = useMutation({
    mutationFn: () => api.mintToken(label),
    onSuccess: (r) => {
      setFresh(r.url)
      setLabel("")
      qc.invalidateQueries({ queryKey: ["mcp-tokens"] })
    },
    onError: (e) => toastManager.add({ title: (e as Error).message, type: "error" }),
  })
  const revoke = useMutation({ mutationFn: api.revokeToken, onSuccess: () => qc.invalidateQueries({ queryKey: ["mcp-tokens"] }) })
  const when = (iso: string | null) => (iso ? `${f.shortDay(iso.slice(0, 10))} ${f.time(iso)}` : t.settings.never)
  return (
    <Block id="ai" title={t.settings.claude} hint={t.settings.claudeHint}>
      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className="rounded-2xl border bg-card p-5 sm:p-6">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              mint.mutate()
            }}
          >
            <Input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder={t.settings.linkName} />
            <Button type="submit" loading={mint.isPending}>
              {t.settings.createLink}
            </Button>
          </form>
          {fresh ? (
            <div className="mt-5 grid gap-3">
              <code className="break-all rounded-xl border border-dashed bg-ink/[0.04] p-3 font-mono text-[12.5px] leading-relaxed">{fresh}</code>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  size="sm"
                  onClick={async () => {
                    await navigator.clipboard.writeText(fresh).catch(() => null)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 2000)
                  }}
                >
                  {copied ? t.settings.copied : t.settings.copy}
                </Button>
                <SegmentedControl size="sm">
                  {(["claude", "chatgpt", "gemini", "terminal"] as const).map((k) => (
                    <SegmentedControlItem key={k} data-pressed={tab === k ? "" : undefined} aria-pressed={tab === k} onClick={() => setTab(k)}>
                      {{ claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini", terminal: "CLI" }[k]}
                    </SegmentedControlItem>
                  ))}
                </SegmentedControl>
              </div>
              <p className="text-muted-foreground text-xs">{t.settings.shownOnce}</p>
              <ol className="list-decimal space-y-0.5 pl-5 text-muted-foreground text-[13px]">
                {t.settings.howTo[tab].map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ol>
              {(tab === "gemini" || tab === "terminal") && (
                <div className="grid gap-1.5">
                  {(tab === "gemini" ? ["gemini"] : ["claude", "gemini"]).map((cli) => (
                    <code key={cli} className="break-all rounded-lg bg-ink/[0.04] px-2 py-1.5 font-mono text-xs">{`${cli} mcp add --transport http aorta "${fresh}"`}</code>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <ol className="mt-5 list-decimal space-y-1 pl-5 text-muted-foreground text-[13px]">
              {t.settings.howTo.claude.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
          )}
        </div>
        <div className="rounded-2xl border bg-card p-5 sm:p-6">
          <div className="font-medium text-[15px]">{t.settings.activeLinks}</div>
          <div className="mt-2 divide-y">
            {tokens.data?.tokens.length === 0 && <p className="py-3 text-muted-foreground text-sm">{t.settings.noLinks}</p>}
            {tokens.data?.tokens.map((k) => (
              <div key={k.id} className="flex items-center gap-3 py-3">
                <span className="size-2 rounded-full bg-[var(--color-good)]" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-sm">{k.label || t.settings.untitled}</div>
                  <div className="truncate font-mono text-xs text-muted-foreground">
                    {k.preview} · {t.settings.lastUsed} {when(k.lastUsedAt)}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant={armed === k.id ? "destructive" : "ghost"}
                  loading={revoke.isPending && revoke.variables === k.id}
                  onClick={() => {
                    if (armed !== k.id) {
                      setArmed(k.id)
                      setTimeout(() => setArmed((a) => (a === k.id ? null : a)), 4000)
                      return
                    }
                    revoke.mutate(k.id)
                  }}
                >
                  {armed === k.id ? t.settings.confirmRevoke : t.settings.revoke}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Block>
  )
}
