import { Fact, PageHeader, Section } from "@/app/shell"
import { useSelectDate } from "@/app/data"
import { DayStrip, Hypnogram, NightBars, StageRow, tone } from "@/components/viz"
import { useI18n } from "@/i18n"
import type { ClockStatus, Dashboard, Range } from "@/lib/api"
import { PatternList } from "@/lib/insights"
import { PeriodPicker } from "./common"

const SLEEP_PATTERNS = new Set(["sleepHrv", "earlyBed", "stepsEfficiency", "activeSleep", "socialJetlag"])

const clockTone = (s: ClockStatus | null) => (s === "later" ? tone.warn : s === "earlier" ? tone.info : s === "usual" ? tone.good : undefined)
const inRange = (v: number, r: Range) => (r ? (v < r[0] ? "low" : v > r[1] ? "high" : "in") : null)

export default function Sleep({ d }: { d: Dashboard }) {
  const { t, f } = useI18n()
  const select = useSelectDate()
  const s = d.sleep
  const n = s.lastNight
  const goal = d.settings.goalSleepMin
  const total = n ? n.stageMinutes.deep + n.stageMinutes.rem + n.stageMinutes.light + n.stageMinutes.awake : 0
  const maxStage = n ? Math.max(n.stageMinutes.light, s.typical.light?.[1] ?? 0, 60) * 1.15 : 60
  const eff = n ? inRange(n.efficiency, s.typical.efficiency) : null
  const need = goal + Math.min(s.debt7 / 4, 60)

  return (
    <div className="animate-in">
      <PageHeader title={t.sleep.title} date={d.date} latest={d.latest} actions={<PeriodPicker />} />
      <div className="mt-6">
        <DayStrip days={d.strip} selected={d.date} metric="asleep" goal={goal} onSelect={(x) => select(x, d.latest)} />
      </div>

      {!n ? (
        <p className="mt-16 text-muted-foreground">{t.sleep.noNight}</p>
      ) : (
        <>
          <div className="mt-10 grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <div className="text-muted-foreground text-[13px]">{t.sleep.asleep}</div>
              <div className="display mt-2 text-[80px] text-foreground sm:text-[96px]">{f.dur(n.asleep)}</div>
              <div className="num mt-4 text-[15px] text-muted-foreground">{t.sleep.inBed(f.time(n.start), f.time(n.end))}</div>
              <div className="mt-8 grid max-w-sm grid-cols-2 gap-8">
                <Fact label={t.sleep.score} value={f.n0(n.score)} hint="/ 100" />
                <Fact
                  label={t.sleep.efficiency}
                  value={`${f.n0(n.efficiency)} %`}
                  status={eff === "in" ? t.status.good : eff === "low" ? t.status.warn : eff === "high" ? t.status.good : null}
                  statusTone={eff === "low" ? tone.warn : tone.good}
                />
              </div>
            </div>
            <div>
              <div className="flex items-baseline justify-between">
                <h2 className="font-semibold text-[17px] tracking-[-0.01em]">{t.sleep.stages}</h2>
                <span className="flex items-center gap-2 text-muted-foreground text-xs">
                  <span className="relative inline-block h-2 w-5 overflow-hidden rounded-full bg-ink/[0.12]">
                    <span className="absolute inset-y-0 left-0 w-0.5 bg-ink/60" />
                    <span className="absolute inset-y-0 right-0 w-0.5 bg-ink/60" />
                  </span>
                  {t.sleep.typical}
                </span>
              </div>
              <div className="mt-2 divide-y">
                {(["deep", "rem", "light", "awake"] as const).map((k) => (
                  <StageRow key={k} kind={k} minutes={n.stageMinutes[k]} total={total} typical={s.typical[k]} max={maxStage} />
                ))}
              </div>
            </div>
          </div>

          {n.stages.length > 0 && (
            <div className="mt-12">
              <Hypnogram stages={n.stages} start={n.start} end={n.end} />
            </div>
          )}

          <Section title={t.sleep.metrics}>
            <div className="grid grid-cols-2 gap-x-8 gap-y-9 sm:grid-cols-3">
              <Fact label={t.sleep.bedtime} value={f.time(n.start)} status={s.bedStatus ? t.sleep.clockStatus[s.bedStatus] : null} statusTone={clockTone(s.bedStatus)} />
              <Fact label={t.sleep.wake} value={f.time(n.end)} status={s.wakeStatus ? t.sleep.clockStatus[s.wakeStatus] : null} statusTone={clockTone(s.wakeStatus)} />
              <Fact
                label={t.sleep.bank}
                value={`${s.bank14 >= 0 ? "+" : "−"}${f.durShort(Math.abs(s.bank14))}`}
                status={s.bank14 >= 0 ? t.sleep.surplus : t.sleep.debt}
                statusTone={s.bank14 >= 0 ? tone.good : tone.warn}
                hint={t.sleep.bankHint}
              />
              <Fact label={t.sleep.regularity} value={s.consistency == null ? "—" : `±${f.n0(s.consistency)} min`} hint={t.sleep.regularityHint(f.clock(s.avgBed))} />
              <Fact label={t.sleep.need} value={f.durShort(need)} hint={t.sleep.needHint} />
              <Fact label={t.tonight.bedtime} value={f.clock(s.suggestedBedtime)} hint={d.settings.goalBedtime ? t.tonight.target(f.clock(d.settings.goalBedtime)) : t.sleep.avg(f.clock(s.avgBed))} />
            </div>
          </Section>
        </>
      )}

      <Section title={t.sleep.history} hint={t.sleep.avg(f.dur(s.avgAsleep))}>
        <NightBars nights={s.nights} goal={goal} selected={d.date} onSelect={(x) => select(x, d.latest)} />
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground text-xs">
          {(["deep", "rem", "light", "awake"] as const).map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: `var(--color-${k})` }} />
              {t.sleep.stage[k]}
            </span>
          ))}
        </div>
      </Section>

      {d.patterns.some((p) => SLEEP_PATTERNS.has(p.key)) && (
        <Section title={t.patterns.title} hint={t.patterns.hint(d.coverage.days)}>
          <PatternList patterns={d.patterns.filter((p) => SLEEP_PATTERNS.has(p.key))} />
        </Section>
      )}
    </div>
  )
}
