import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { DateField } from "@/components/date-field"
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control"
import { api } from "@/lib/api"
import { PageHeader, Section } from "@/app/shell"
import { TrendLine } from "@/components/viz"
import { PeriodPicker } from "./common"
import { useI18n } from "@/i18n"
import type { AgeFactor, Dashboard } from "@/lib/api"
import { cn } from "@/lib/utils"

export default function Longevity({ d }: { d: Dashboard }) {
  const { t } = useI18n()
  const age = d.age

  return (
    <div className="animate-in">
      <PageHeader title={t.longevity.title} actions={age.status === "ok" ? <PeriodPicker /> : undefined} />

      {age.status !== "ok" ? (
        <div className="mt-14 max-w-lg">
          <h2 className="font-semibold text-xl">{t.longevity.age}</h2>
          <p className="mt-2 text-muted-foreground leading-relaxed">{age.status === "needsBirthDate" ? t.longevity.needsBirth : t.longevity.notEnough}</p>
          {age.status === "needsBirthDate" && <BirthForm />}
        </div>
      ) : (
        <AgeView d={d} />
      )}
    </div>
  )

}

function AgeView({ d }: { d: Dashboard }) {
  const { t, f } = useI18n()
  if (d.age.status !== "ok") return null
  const a = d.age
  const L = t.longevity
  const history = a.history ?? []
  const allFactors = a.factors ?? []
  const gap = Math.abs(a.delta) < 0.05 ? null : a.delta
  const reading = (x: AgeFactor) => {
    if (x.value == null) return x.key === "vo2max" ? L.vo2Missing : L.notMeasured
    switch (x.key) {
      case "rhr":
        return `${f.n0(x.value)} ${L.unit.rhr}`
      case "steps":
        return `${f.n0(x.value)} ${L.unit.steps}`
      case "sleepDuration":
        return f.dur(x.value * 60)
      case "azm":
        return `${f.n0(x.value)} ${L.unit.azm}`
      case "vo2max":
        return `${f.n1(x.value)} ${L.unit.vo2max} · ${L.unit.expected} ${f.n1(x.expected)}`
      case "sleepRegularity":
        return `±${f.n0(x.value)} min`
      default:
        return f.n1(x.value)
    }
  }
  const max = Math.max(1, ...allFactors.map((x) => Math.abs(x.years)))
  const groups = [
    { title: L.core, items: allFactors.filter((x) => x.core) },
    { title: L.optional, items: allFactors.filter((x) => !x.core) },
  ]
  const trendColor = a.trend === "improved" ? "var(--color-good)" : a.trend === "deteriorated" ? "var(--color-mid)" : undefined
  return (
    <>
      <div className="mt-10 grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <div className="text-muted-foreground text-[13px]">{L.age}</div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="display text-[112px]">{f.n1(a.biological)}</span>
            <span className="text-muted-foreground text-lg">{L.years}</span>
          </div>
          <p className="mt-4 text-[17px] text-foreground/80">
            <span style={{ color: gap == null ? undefined : gap < 0 ? "var(--color-good)" : "var(--color-mid)" }}>
              {gap == null ? L.same : gap < 0 ? L.younger(f.n1(-gap)) : L.older(f.n1(gap))}
            </span>
            <span className="text-muted-foreground"> · {L.real(f.n1(a.chronological))}</span>
          </p>
          <p className="mt-2 max-w-[48ch] text-muted-foreground text-sm">{L.ageHint}</p>
        </div>
        <div className="lg:pt-6">
          <div className="text-muted-foreground text-[13px]">{L.trend}</div>
          {a.change != null && a.trend ? (
            <>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="display text-[72px]">{f.signed(a.change, 1)}</span>
                <span className="text-muted-foreground text-lg">{L.years}</span>
              </div>
              <p className="mt-3 text-[15px]" style={{ color: trendColor }}>
                {L.trendState[a.trend]}
              </p>
              <p className="mt-2 max-w-[40ch] text-muted-foreground text-sm">{L.trendHint}</p>
            </>
          ) : (
            <p className="mt-3 max-w-[40ch] text-muted-foreground text-sm">{L.noTrend}</p>
          )}
        </div>
      </div>

      {history.filter((p) => p[1] != null).length > 1 && (
        <Section title={L.history} hint={L.historyHint}>
          <TrendLine points={history} lo={null} hi={null} mean={a.chronological} color="var(--color-ink)" unit={L.years} digits={1} height={160} />
        </Section>
      )}

      <Section title={L.factors} hint={L.factorsHint(a.validWeeks)}>
        {groups.map((g) => (
          <div key={g.title} className="mb-8 last:mb-0">
            <div className="mb-1 text-muted-foreground text-xs">{g.title}</div>
            <ul className="divide-y">
              {g.items.map((x) => {
                const good = x.years < 0
                const color = x.years === 0 ? "var(--color-muted-foreground)" : good ? "var(--color-good)" : "var(--color-mid)"
                return (
                  <li key={x.key} className={cn("grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_4.5rem] items-center gap-x-6 py-4", !x.measured && "opacity-60")}>
                    <div className="min-w-0">
                      <div className="text-[15px]">{L.factor[x.key] ?? x.key}</div>
                      <div className="num truncate text-muted-foreground text-xs">
                        {reading(x)} · {L.reference[x.key]}
                      </div>
                    </div>
                    <div className="relative h-1.5 rounded-full bg-ink/[0.05]" title={x.measured ? L.risk(f.n1(x.hazardRatio)) : undefined}>
                      <div className="absolute inset-y-[-4px] left-1/2 w-px bg-ink/25" />
                      {x.measured && x.years !== 0 && (
                        <div className="absolute inset-y-0 rounded-full" style={good ? { right: "50%", width: `${(-x.years / max) * 50}%`, background: color } : { left: "50%", width: `${(x.years / max) * 50}%`, background: color }} />
                      )}
                    </div>
                    <span className="num text-right font-medium text-sm" style={{ color }}>
                      {x.measured ? f.signed(x.years, 1) : "—"}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </Section>
      <p className="mt-12 text-muted-foreground/70 text-xs">
        <a href="https://arxiv.org/abs/2611.08568" target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
          {L.source}
        </a>
        {" · "}
        {t.common.estimate}
      </p>
    </>
  )
}

function BirthForm() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [birth, setBirth] = useState("")
  const [sex, setSex] = useState<"male" | "female" | null>(null)
  const save = useMutation({
    mutationFn: () => api.saveProfile({ birthDate: birth, sex }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dashboard"] })
      qc.invalidateQueries({ queryKey: ["profile"] })
    },
  })
  return (
    <form
      className="mt-6 flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (birth) save.mutate()
      }}
    >
      <label className="grid gap-1.5 text-muted-foreground text-xs">
        {t.settings.birthDate}
        <DateField value={birth || null} placeholder={t.settings.unset} onChange={setBirth} />
      </label>
      <SegmentedControl>
        {(["male", "female"] as const).map((x) => (
          <SegmentedControlItem key={x} data-pressed={sex === x ? "" : undefined} aria-pressed={sex === x} onClick={() => setSex(x)}>
            {x === "male" ? t.settings.male : t.settings.female}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <Button type="submit" disabled={!birth} loading={save.isPending}>
        {t.longevity.age}
      </Button>
      {save.isError && <p className="w-full text-destructive-foreground text-xs">{(save.error as Error).message}</p>}
    </form>
  )
}
