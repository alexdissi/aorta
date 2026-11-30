import { PageHeader, Section } from "@/app/shell"
import { useSelectDate } from "@/app/data"
import { DayStrip, Dial, recoveryColor, TrendLine } from "@/components/viz"
import { useI18n } from "@/i18n"
import type { Dashboard, LoadDay, Trend } from "@/lib/api"
import { PatternList, SignalList } from "@/lib/insights"
import { DriverList, PeriodPicker } from "./common"


function TrendBlock({ tr }: { tr: Trend }) {
  const { t, f } = useI18n()
  const digits = tr.key === "hrv" || tr.key === "rhr" ? 0 : 1
  const fmt = (v: number | null) => (tr.key === "temp" ? f.signed(v, 1) : digits ? f.n1(v) : f.n0(v))
  let change: { text: string; color?: string } | null = null
  if (tr.last7 != null && tr.prev7 != null) {
    const delta = tr.last7 - tr.prev7
    const small = digits ? 0.15 : 1
    if (Math.abs(delta) < small) change = { text: t.recovery.stable }
    else {
      const good = tr.better === "up" ? delta > 0 : tr.better === "down" ? delta < 0 : null
      change = { text: t.recovery.weekChange(f.signed(delta, digits), tr.unit), color: good == null ? undefined : good ? "var(--color-good)" : "var(--color-mid)" }
    }
  }
  const meta = t.recovery.metric[tr.key]
  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="font-medium text-[15px]">{meta.title}</div>
          <div className="text-muted-foreground text-xs">{meta.hint}</div>
        </div>
        <div className="text-right">
          <div className="num font-medium text-[22px] tracking-[-0.02em]">
            {fmt(tr.latest)}
            <span className="ml-1 font-normal text-muted-foreground text-xs">{tr.unit}</span>
          </div>
          {change && (
            <div className="text-xs" style={{ color: change.color ?? "var(--color-muted-foreground)" }}>
              {change.text}
            </div>
          )}
        </div>
      </div>
      <div className="mt-3">
        <TrendLine points={tr.points} lo={tr.lo} hi={tr.hi} mean={tr.mean} color="var(--color-ink)" unit={tr.unit} digits={digits} height={128} />
      </div>
    </div>
  )
}

function Calendar({ days }: { days: LoadDay[] }) {
  const { f } = useI18n()
  const first = days[0] ? f.parseDay(days[0].date).getDay() : 1
  const offset = (first + 6) % 7
  const cells: (LoadDay | null)[] = [...Array(offset).fill(null), ...days]
  const weeks: (LoadDay | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  const monday = days.find((d) => f.parseDay(d.date).getDay() === 1)?.date
  const letters = Array.from({ length: 7 }, (_, i) => {
    if (!monday) return ""
    const x = f.parseDay(monday)
    x.setDate(x.getDate() + i)
    return f.weekday(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`)
  })
  return (
    <div className="overflow-x-auto">
      <div className="inline-grid grid-flow-col gap-1.5" style={{ gridTemplateRows: "16px repeat(7, minmax(0, 1fr))", gridAutoColumns: weeks.length > 6 ? "22px" : "30px" }}>
        <div />
        {letters.map((l, i) => (
          <div key={i} className="grid w-5 place-items-center text-[10px] text-muted-foreground uppercase">
            {l}
          </div>
        ))}
        {weeks.map((w, wi) => {
          const firstDay = w.find(Boolean)
          return [
            <div key={`h${wi}`} className="truncate text-[10px] text-muted-foreground">
              {firstDay && (wi === 0 || f.parseDay(firstDay.date).getDate() <= 7) ? (weeks.length > 6 ? f.shortDay(firstDay.date).split(" ")[1] ?? "" : f.dayNum(firstDay.date)) : weeks.length > 6 ? "" : firstDay ? f.dayNum(firstDay.date) : ""}
            </div>,
            ...Array.from({ length: 7 }, (_, di) => {
              const c = w[di]
              return c ? (
                <div
                  key={c.date}
                  title={`${f.day(c.date)} · ${f.n0(c.recovery)}`}
                  className="aspect-square rounded-[5px]"
                  style={{ background: c.recovery == null ? "color-mix(in srgb, var(--color-ink) 5%, transparent)" : recoveryColor(c.recovery), opacity: c.recovery == null ? 1 : 0.35 + (c.recovery / 100) * 0.65 }}
                />
              ) : (
                <div key={`e${wi}-${di}`} />
              )
            }),
          ]
        })}
      </div>
    </div>
  )
}

export default function Recovery({ d }: { d: Dashboard }) {
  const { t, f } = useI18n()
  const select = useSelectDate()
  const s = d.today.scores
  const v = t.verdict[d.today.verdict]
  const shown = d.trends.filter((x) => x.points.some((p) => p[1] != null))

  return (
    <div className="animate-in">
      <PageHeader title={t.recovery.title} date={d.date} latest={d.latest} actions={<PeriodPicker />} />
      <div className="mt-6">
        <DayStrip days={d.strip} selected={d.date} metric="recovery" onSelect={(x) => select(x, d.latest)} />
      </div>

      <div className="mt-10 grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center lg:flex-col lg:items-start">
          <div className="w-44 sm:w-52"><Dial percent value={s.recovery} color={recoveryColor(s.recovery)} size={208} stroke={11} label={t.scores.recovery} /></div>
          <div>
            <h2 className="font-semibold text-[28px] tracking-[-0.03em]">
              {v.title}
            </h2>
            <p className="mt-2 max-w-[44ch] text-pretty text-foreground/75 leading-relaxed">{v.body(d.today.effortTarget[0], d.today.effortTarget[1])}</p>
          </div>
        </div>
        <div>
          <h2 className="font-semibold text-[17px] tracking-[-0.01em]">{t.recovery.contributors}</h2>
          <p className="mt-0.5 text-muted-foreground text-[13px]">{t.drivers.hint}</p>
          <div className="mt-3">
            <DriverList drivers={d.today.drivers} />
          </div>
        </div>
      </div>

      <Section title={t.recovery.signals}>{d.signals.length ? <SignalList signals={d.signals} /> : <p className="text-muted-foreground text-sm">{t.recovery.noSignals}</p>}</Section>

      <Section title={t.recovery.trends} hint={t.recovery.trendsHint}>
        <div className="grid gap-x-14 gap-y-12 md:grid-cols-2">
          {shown.map((tr) => (
            <TrendBlock key={tr.key} tr={tr} />
          ))}
        </div>
      </Section>

      <Section title={t.recovery.calendar} hint={t.recovery.avg(f.n0(d.load.recoveryAvg), d.range)}>
        <Calendar days={d.load.days} />
        <div className="mt-4 flex gap-5 text-xs">
          <span className="text-[var(--color-good)]">{t.recovery.green(d.load.greenDays)}</span>
          <span className="text-[var(--color-low)]">{t.recovery.red(d.load.redDays)}</span>
        </div>
      </Section>

      {d.patterns.some((p) => p.key === "effortRecovery" || p.key === "sleepHrv") && (
        <Section title={t.patterns.title} hint={t.patterns.hint(d.coverage.days)}>
          <PatternList patterns={d.patterns.filter((p) => p.key === "effortRecovery" || p.key === "sleepHrv")} />
        </Section>
      )}
    </div>
  )
}
