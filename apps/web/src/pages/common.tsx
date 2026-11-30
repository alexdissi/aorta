import { Contributor, tone } from "@/components/viz"
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { useI18n } from "@/i18n"
import type { Dashboard, Driver } from "@/lib/api"
import { RANGES, usePeriod } from "@/app/data"

export function useDriverText() {
  const { t, f } = useI18n()
  const value = (d: Driver) => {
    if (d.value == null) return "—"
    if (d.key === "sleep") return f.dur(d.value)
    if (d.key === "temp") return `${f.signed(d.value, 1)} °C`
    if (d.key === "resp") return `${f.n1(d.value)} rpm`
    return `${f.n0(d.value)} ${d.unit}`
  }
  const detail = (d: Driver) => {
    if (d.value == null || d.baseline == null) return t.drivers.noBaseline
    if (d.key === "sleep") return d.delta! >= 0 ? t.drivers.sleepOk : t.drivers.sleepShort(f.dur(d.delta))
    if (d.key === "hrv") return t.drivers.vsNormal(`${f.signed(d.deltaPct)} %`, `${f.n0(d.baseline)} ms`)
    if (d.key === "rhr") return t.drivers.vsNormal(`${f.signed(d.delta)} bpm`, `${f.n0(d.baseline)}`)
    if (d.key === "resp") return t.drivers.vsNormal(f.signed(d.delta, 1), f.n1(d.baseline))
    return t.drivers.vsNormal(`${f.signed(d.delta, 1)} °C`, `${f.signed(d.baseline, 1)} °C`)
  }
  const fill = (d: Driver) => {
    if (d.value == null) return null
    if (d.key === "sleep") return (d.value / (d.baseline || 480)) * 100
    const z = d.z ?? 0
    if (d.key === "hrv") return 55 + z * 20
    if (d.key === "rhr") return 55 - z * 20
    return 85 - Math.abs(z) * 25
  }
  return { value, detail, fill }
}

export function DriverList({ drivers }: { drivers: Driver[] }) {
  const { t } = useI18n()
  const d = useDriverText()
  return (
    <div className="divide-y">
      {drivers.map((x) => (
        <Contributor
          key={x.key}
          label={t.drivers[x.key]}
          value={d.value(x)}
          status={t.status[x.tone as keyof typeof t.status]}
          statusTone={tone[x.tone]}
          fill={d.fill(x)}
          detail={d.detail(x)}
        />
      ))}
    </div>
  )
}

export function PeriodPicker() {
  const { t } = useI18n()
  const [value, onChange] = usePeriod()
  return (
    <SegmentedControl size="sm" aria-label={t.common.period}>
      {RANGES.map((r) => (
        <SegmentedControlItem key={r} data-pressed={value === r ? "" : undefined} aria-pressed={value === r} onClick={() => onChange(r)}>
          <span className="num">{t.common.days(r)}</span>
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

export function PageSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-9 w-56 rounded-lg" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  )
}

export function FirstSync({ data }: { data: Dashboard }) {
  const { t } = useI18n()
  const failed = data.sync.status === "failed"
  return (
    <div className="mx-auto max-w-md py-28 text-center">
      {failed ? null : <Spinner className="mx-auto size-6" />}
      <h1 className="mt-6 font-semibold text-xl">{failed ? t.firstSync.failed : t.firstSync.title}</h1>
      <p className="mt-2 text-muted-foreground text-sm">{failed ? data.sync.error : t.firstSync.body}</p>
    </div>
  )
}
