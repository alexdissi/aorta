import { Bike, Dumbbell, Footprints, Mountain, PersonStanding, Waves, Zap } from "lucide-react"
import { Fact, PageHeader, Section } from "@/app/shell"
import { useSelectDate } from "@/app/data"
import { DayStrip, Gauge, LoadChart, TargetTrack } from "@/components/viz"
import { useI18n } from "@/i18n"
import type { Dashboard } from "@/lib/api"
import { cn } from "@/lib/utils"
import { PeriodPicker } from "./common"

function workoutIcon(type: string | null) {
  const x = (type ?? "").toUpperCase()
  if (x.includes("RUN")) return Zap
  if (x.includes("BIK") || x.includes("CYCL")) return Bike
  if (x.includes("SWIM")) return Waves
  if (x.includes("HIK")) return Mountain
  if (x.includes("WALK")) return Footprints
  if (x.includes("STRENGTH") || x.includes("WEIGHT")) return Dumbbell
  return PersonStanding
}

export default function Activity({ d }: { d: Dashboard }) {
  const { t, f } = useI18n()
  const select = useSelectDate()
  const td = d.today
  const effort = td.scores.effort ?? 0
  const [lo, hi] = td.effortTarget
  const L = d.load
  const acwrKey = L.acwr == null ? "none" : L.acwr < 0.8 ? "low" : L.acwr <= 1.3 ? "ideal" : L.acwr <= 1.5 ? "high" : "over"
  const acwr = t.activity.acwrState[acwrKey]
  const expected = (L.weekAzmGoal / 7) * L.weekDaysElapsed
  const weekDays = d.strip.slice(-L.weekDaysElapsed)
  const dailyGoal = d.settings.goalZoneMinutes
  const azmOf = (date: string) => L.days.find((x) => x.date === date)?.azm ?? null
  const monday = weekDays[0] ? f.parseDay(weekDays[0].date) : new Date()
  const weekDate = (i: number) => {
    const x = new Date(monday)
    x.setDate(x.getDate() + i)
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`
  }

  return (
    <div className="animate-in">
      <PageHeader title={t.activity.title} date={d.date} latest={d.latest} actions={<PeriodPicker />} />
      <div className="mt-6">
        <DayStrip days={d.strip} selected={d.date} metric="effort" onSelect={(x) => select(x, d.latest)} />
      </div>

      <div className="mt-10 grid gap-x-16 gap-y-12 lg:grid-cols-2">
        <div>
          <div className="text-muted-foreground text-[13px]">{t.activity.effortToday}</div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="display text-[96px]">{f.n0(effort)}</span>
            <span className="num text-muted-foreground">/ 100</span>
          </div>
          <div className="mt-6 max-w-md">
            <TargetTrack value={effort} lo={lo} hi={hi} />
          </div>
          <p className="mt-3 text-muted-foreground text-sm">
            {t.effort.target(lo, hi)} · {effort < lo ? t.effort.below(Math.round(lo - effort)) : effort > hi ? t.effort.above : t.effort.inside}
          </p>
          <div className="mt-10 grid max-w-md grid-cols-3 gap-6">
            <Fact label={t.activity.steps} value={f.n0(td.totals.steps)} hint={f.distance(td.totals.distanceKm)} />
            <Fact label={t.activity.zoneMinutes} value={f.n0(td.totals.zoneMinutes)} />
            <Fact label="kcal" value={f.n0(td.totals.activeKcal)} />
          </div>
        </div>

        <div>
          <h2 className="font-semibold text-[17px] tracking-[-0.01em]">{t.activity.week}</h2>
          <div className="mt-1 flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">{t.activity.zoneMinutes}</span>
            <span className="num">
              <span className="font-medium">{f.n0(L.weekAzm)}</span>
              <span className="text-muted-foreground"> / {f.n0(L.weekAzmGoal)}</span>
            </span>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-2">
            {Array.from({ length: 7 }, (_, i) => {
              const day = weekDays[i]
              const v = day ? azmOf(day.date) : null
              const pct = v == null ? 0 : Math.min(1, v / dailyGoal)
              const r = 15
              const c = 2 * Math.PI * r
              return (
                <div key={i} className="flex flex-col items-center gap-1.5">
                  <svg width={38} height={38} className="-rotate-90" aria-hidden>
                    <circle cx={19} cy={19} r={r} fill="none" stroke="var(--color-ink)" strokeOpacity={0.08} strokeWidth={4} />
                    {pct > 0 && <circle cx={19} cy={19} r={r} fill="none" stroke={pct >= 1 ? "var(--color-good)" : "var(--color-brand-2)"} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} />}
                  </svg>
                  <span className={cn("text-[10px] uppercase", day ? "text-foreground/80" : "text-muted-foreground/50")}>{f.weekday(weekDate(i))}</span>
                </div>
              )
            })}
          </div>
          <p className="mt-4 text-muted-foreground text-[13px]">{L.weekAzm >= expected ? t.activity.ahead : t.activity.behind(f.n0(expected - L.weekAzm))}</p>
          <div className="mt-8 grid grid-cols-2 gap-6">
            <Fact label={t.activity.steps} value={f.n0(L.steps7)} hint={`${t.activity.perDay} · ${t.activity.goal(f.n0(d.settings.goalSteps))}`} />
            <Fact label={t.activity.zoneMinutes} value={f.n0(L.azm7)} hint={`${t.activity.perDay} · ${t.activity.goal(f.n0(dailyGoal))}`} />
          </div>
        </div>
      </div>

      <Section title={t.activity.load} hint={t.activity.loadHint}>
        <LoadChart days={L.days} />
        <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="relative">
            <Gauge ratio={L.acwr} size={160} />
            <div className="num absolute inset-x-0 bottom-0 text-center font-medium text-lg">{L.acwr == null ? "—" : `${f.n1(L.acwr)}×`}</div>
          </div>
          <div className="max-w-[44ch]">
            <div className="font-medium text-[17px]">{acwr.title}</div>
            <p className="mt-1 text-muted-foreground text-sm">
              {L.acwr != null && `${t.activity.load7(`${f.n1(L.acwr)}×`)} `}
              {acwr.body}
            </p>
          </div>
        </div>
      </Section>

      <Section title={t.activity.workouts} hint={d.workouts.count ? t.activity.workoutsHint(d.workouts.count, f.dur(d.workouts.minutes), d.range) : undefined}>
        {d.workouts.items.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t.activity.noWorkouts}</p>
        ) : (
          <ul className="divide-y">
            {d.workouts.items.map((w) => {
              const Icon = workoutIcon(w.type)
              const z = w.zones
              const zt = z ? z.light + z.moderate + z.vigorous + z.peak : 0
              return (
                <li key={w.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 py-3.5">
                  <Icon className="size-5 text-muted-foreground" strokeWidth={1.6} />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[15px]">{(w.type && t.activity.type[w.type]) ?? w.title}</div>
                    <div className="num truncate text-muted-foreground text-xs">
                      {f.day(w.start.slice(0, 10))} · {f.time(w.start)}
                      {w.distanceKm != null && ` · ${f.distance(w.distanceKm)}`}
                      {(w.type ?? "").toUpperCase().match(/BIK|CYCL/) ? (w.distanceKm != null ? ` · ${f.speed(w.distanceKm, w.minutes)}` : "") : w.pace ? ` · ${f.pace(w.pace)}` : ""}
                      {w.avgHr != null && ` · ${f.n0(w.avgHr)} bpm`}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="num font-medium text-sm">{f.dur(w.minutes)}</span>
                    {zt > 0 && z && (
                      <div className="flex h-1 w-20 overflow-hidden rounded-full" title={t.activity.zones}>
                        <div style={{ width: `${(z.light / zt) * 100}%` }} className="bg-ink/25" />
                        <div style={{ width: `${(z.moderate / zt) * 100}%` }} className="bg-[var(--color-good)]" />
                        <div style={{ width: `${(z.vigorous / zt) * 100}%` }} className="bg-[var(--color-mid)]" />
                        <div style={{ width: `${(z.peak / zt) * 100}%` }} className="bg-[var(--color-low)]" />
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Section>
    </div>
  )
}
