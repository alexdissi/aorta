import { ArrowRight, Moon } from "lucide-react"
import { PageHeader, Section } from "@/app/shell"
import { useSelectDate } from "@/app/data"
import { PeriodPicker } from "./common"
import { DayStrip, Dial, recoveryColor, TargetTrack } from "@/components/viz"
import { useI18n } from "@/i18n"
import type { Dashboard } from "@/lib/api"
import { PatternList, SignalList } from "@/lib/insights"
import { Link } from "@/lib/router"
import { DriverList } from "./common"

export default function Today({ d }: { d: Dashboard }) {
  const { t, f } = useI18n()
  const select = useSelectDate()
  const td = d.today
  const s = td.scores
  const v = t.verdict[td.verdict]
  const [lo, hi] = td.effortTarget
  const effort = s.effort ?? 0
  const qs = d.date !== d.latest ? `?date=${d.date}` : ""
  const effortNote = td.verdict === "unknown" ? null : effort < lo ? t.effort.below(Math.round(lo - effort)) : effort > hi ? t.effort.above : t.effort.inside
  const bedtime = d.settings.goalBedtime

  return (
    <div className="animate-in">
      <PageHeader title={t.nav.today} date={d.date} latest={d.latest} actions={<PeriodPicker />} />
      <div className="mt-6">
        <DayStrip days={d.strip} selected={d.date} metric="recovery" onSelect={(x) => select(x, d.latest)} />
      </div>

      <div className="mt-10 grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div>
          <h2 className="text-balance font-semibold text-[40px] leading-[1.05] tracking-[-0.035em] sm:text-[52px]">
            {v.title}
          </h2>
          <p className="mt-4 max-w-[52ch] text-pretty text-[17px] text-foreground/80 leading-relaxed">{v.body(lo, hi)}</p>

          <div className="mt-10 grid grid-cols-3 items-start justify-items-center gap-4 sm:max-w-[560px] sm:gap-8">
            <Dial percent value={s.recovery} color={recoveryColor(s.recovery)} size={156} stroke={9} label={t.scores.recovery} />
            <Dial value={s.sleep} color="var(--color-sleep)" size={156} stroke={9} label={t.scores.sleep} sub={d.sleep.lastNight ? f.dur(d.sleep.lastNight.asleep) : undefined} />
            <Dial value={s.effort} color="var(--color-brand-2)" size={156} stroke={9} label={t.scores.effort} sub={t.effort.target(lo, hi)} />
          </div>

          <div className="mt-10 sm:max-w-[520px]">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">{t.effort.title}</span>
              <span className="num">
                <span className="font-medium">{f.n0(effort)}</span>
                <span className="text-muted-foreground"> / {t.effort.target(lo, hi)}</span>
              </span>
            </div>
            <div className="mt-3">
              <TargetTrack value={effort} lo={lo} hi={hi} />
            </div>
            {effortNote && <p className="mt-2.5 text-muted-foreground text-[13px]">{effortNote}</p>}
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold text-[17px] tracking-[-0.01em]">{t.drivers.title}</h2>
            <Link to={`/recovery${qs}`} className="flex items-center gap-1 text-muted-foreground text-xs hover:text-foreground">
              {t.common.seeMore} <ArrowRight className="size-3" />
            </Link>
          </div>
          <p className="mt-0.5 text-muted-foreground text-[13px]">{t.drivers.hint}</p>
          <div className="mt-3">
            <DriverList drivers={td.drivers} />
          </div>
        </div>
      </div>

      <Section title={t.tonight.title} action={<Link to={`/sleep${qs}`} className="flex items-center gap-1 text-muted-foreground text-xs hover:text-foreground">{t.common.seeMore} <ArrowRight className="size-3" /></Link>}>
        <div className="flex flex-wrap items-end gap-x-14 gap-y-6">
          <div className="flex items-center gap-5">
            <Moon className="size-7 text-muted-foreground" strokeWidth={1.5} />
            <div>
              <div className="text-muted-foreground text-[13px]">{t.tonight.bedtime}</div>
              <div className="display mt-1 text-[56px]">{f.clock(d.sleep.suggestedBedtime)}</div>
            </div>
          </div>
          <div className="max-w-[44ch] pb-1.5 text-muted-foreground text-sm leading-relaxed">
            {d.sleep.debt7 > 0 ? t.tonight.debt(f.dur(d.sleep.debt7)) : t.tonight.noDebt}
            {bedtime && <span className="block text-foreground/70">{t.tonight.target(f.clock(bedtime))}</span>}
          </div>
        </div>
      </Section>

      {d.signals.length > 0 && (
        <Section title={t.recovery.signals}>
          <SignalList signals={d.signals} />
        </Section>
      )}

      {d.patterns.length > 0 && (
        <Section title={t.patterns.title} hint={t.patterns.hint(d.coverage.days)}>
          <PatternList patterns={d.patterns.slice(0, 3)} />
        </Section>
      )}

      <p className="mt-16 text-muted-foreground/70 text-xs">{t.common.estimate}</p>
    </div>
  )
}
