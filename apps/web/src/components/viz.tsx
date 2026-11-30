import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import type { LoadDay, NightRow, Range, Stage, StripDay } from "@/lib/api"
import { useI18n } from "@/i18n"
import { cn } from "@/lib/utils"

export const tone = {
  good: "var(--color-good)",
  neutral: "color-mix(in srgb, var(--color-foreground) 62%, transparent)",
  warn: "var(--color-mid)",
  bad: "var(--color-low)",
  info: "var(--color-info)",
} as Record<string, string>

export const recoveryColor = (v: number | null | undefined) =>
  v == null ? "var(--color-muted-foreground)" : v >= 67 ? "var(--color-good)" : v >= 34 ? "var(--color-mid)" : "var(--color-low)"

export const STAGE_COLOR: Record<string, string> = {
  awake: "var(--color-awake)",
  rem: "var(--color-rem)",
  light: "var(--color-light)",
  deep: "var(--color-deep)",
  unknown: "var(--color-muted-foreground)",
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.getBoundingClientRect().width)
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

function Tip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-[0_8px_24px_rgb(0_0_0/45%)]"
      style={{ left: Math.min(Math.max(x, 72), width - 72), top: y - 10 }}
    >
      {children}
    </div>
  )
}

export function TargetTrack({ value, lo, hi, color = "var(--color-brand-2)" }: { value: number; lo: number; hi: number; color?: string }) {
  return (
    <div className="relative h-2 overflow-hidden rounded-full bg-ink/[0.06]">
      <div className="absolute inset-y-0 bg-ink/[0.12]" style={{ left: `${lo}%`, width: `${hi - lo}%` }} />
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} />
      <div className="absolute inset-y-0 w-0.5 bg-ink/60" style={{ left: `${lo}%` }} />
      <div className="absolute inset-y-0 w-0.5 bg-ink/60" style={{ left: `calc(${hi}% - 2px)` }} />
    </div>
  )
}

export function Dial({ value, color, size = 148, stroke = 9, label, sub, percent = false, gradient }: { value: number | null; color: string; size?: number; stroke?: number; label: string; sub?: ReactNode; percent?: boolean; gradient?: [string, string] }) {
  const gid = useId()
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = value == null ? 0 : Math.max(0, Math.min(100, value)) / 100
  return (
    <figure className="flex w-full flex-col items-center gap-3" style={{ maxWidth: size }}>
      <div className="relative aspect-square w-full [container-type:inline-size]">
        <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden>
          {gradient && (
            <defs>
              <linearGradient id={gid} x1="0" y1="1" x2="1" y2="0">
                <stop offset="0" stopColor={gradient[0]} />
                <stop offset="1" stopColor={gradient[1]} />
              </linearGradient>
            </defs>
          )}
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-ink)" strokeOpacity={0.07} strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={gradient ? `url(#${gid})` : color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * pct} ${c}`}
            style={{ ["--len" as string]: `${c * pct}`, animation: "draw .9s cubic-bezier(.16,1,.3,1) both" }}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="display text-[30cqw] text-foreground">
            {value == null ? "—" : Math.round(value)}
            {percent && value != null && <span className="ml-[0.04em] align-top text-[0.34em] font-normal text-muted-foreground">%</span>}
          </span>
        </div>
      </div>
      <figcaption className="text-center">
        <div className="font-medium text-[13px] text-foreground/90">{label}</div>
        {sub && <div className="text-muted-foreground text-xs">{sub}</div>}
      </figcaption>
    </figure>
  )
}

export function DayStrip({ days, selected, metric, goal, onSelect }: { days: StripDay[]; selected: string; metric: "recovery" | "sleep" | "effort" | "asleep"; goal?: number; onSelect: (d: string) => void }) {
  const { f, t } = useI18n()
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>("[data-selected]")
    el?.scrollIntoView({ block: "nearest", inline: "center" })
  }, [selected])
  const max = metric === "asleep" ? Math.max(goal ?? 480, ...days.map((d) => d.asleep ?? 0)) : 100
  const color = (d: StripDay) => {
    const v = d[metric]
    if (v == null) return "color-mix(in srgb, var(--color-ink) 10%, transparent)"
    if (metric === "recovery") return recoveryColor(v)
    if (metric === "effort") return "var(--color-brand-2)"
    return "var(--color-sleep)"
  }
  const known = days.map((d) => d[metric]).filter((v): v is number => v != null)
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : null
  return (
    <div>
    <div className="mb-2 flex items-baseline justify-between gap-4 text-[13px]">
      <span>
        <span className="text-foreground/90">{t.common.strip[metric]}</span>
        <span className="text-muted-foreground"> · {t.common.lastDays(days.length)}</span>
      </span>
      {avg != null && <span className="num text-muted-foreground">{t.common.avg} {metric === "asleep" ? f.dur(avg) : Math.round(avg)}</span>}
    </div>
    <div ref={ref} className="-mx-1 flex snap-x gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="listbox" aria-label={t.common.strip[metric]}>
      {days.map((d) => {
        const v = d[metric]
        const h = v == null ? 3 : Math.max(4, (v / max) * 44)
        const sel = d.date === selected
        return (
          <button
            key={d.date}
            type="button"
            role="option"
            aria-selected={sel}
            data-selected={sel ? "" : undefined}
            disabled={!d.hasData}
            onClick={() => onSelect(d.date)}
            className={cn(
              "group flex min-w-9 flex-1 shrink-0 snap-center flex-col items-center gap-1.5 rounded-xl py-2 transition-colors duration-150 disabled:opacity-30",
              sel ? "bg-ink/[0.07]" : "hover:bg-ink/[0.04]",
            )}
          >
            <div className="flex h-11 items-end">
              <div className="w-2 rounded-full transition-[height] duration-300" style={{ height: h, background: color(d), opacity: sel ? 1 : 0.72 }} />
            </div>
            <span className={cn("text-[10px] uppercase", sel ? "text-foreground" : "text-muted-foreground")}>{f.weekday(d.date)}</span>
            <span className={cn("num text-xs", sel ? "font-semibold text-foreground" : "text-muted-foreground")}>{f.dayNum(d.date)}</span>
          </button>
        )
      })}
    </div>
    </div>
  )
}

export function Contributor({ label, value, status, statusTone, fill, detail, href }: { label: string; value: ReactNode; status?: string; statusTone: string; fill: number | null; detail?: ReactNode; href?: string }) {
  const body = (
    <>
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-[15px]">{label}</span>
        <span className="flex items-baseline gap-2 text-right">
          <span className="num font-medium">{value}</span>
          {status && (
            <span className="text-xs" style={{ color: statusTone }}>
              {status}
            </span>
          )}
        </span>
      </div>
      <div className="mt-2.5 h-[3px] rounded-full bg-ink/[0.07]">
        {fill != null && <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(3, Math.min(100, fill))}%`, background: statusTone }} />}
      </div>
      {detail && <div className="mt-1.5 text-muted-foreground text-xs">{detail}</div>}
    </>
  )
  return href ? (
    <a href={href} className="block py-3.5">
      {body}
    </a>
  ) : (
    <div className="py-3.5">{body}</div>
  )
}

const LANES = ["awake", "rem", "light", "deep"]

export function Hypnogram({ stages, start, end, height = 168 }: { stages: Stage[]; start: string; end: string; height?: number }) {
  const { f, t } = useI18n()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const t0 = new Date(start).getTime()
  const t1 = new Date(end).getTime()
  const padL = 72
  const padB = 22
  const laneH = (height - padB) / 4
  const w = Math.max(0, width - padL - 4)
  const x = (t: number) => padL + ((t - t0) / (t1 - t0 || 1)) * w
  const ly = (k: string) => (Math.max(0, LANES.indexOf(k === "unknown" ? "light" : k)) + 0.5) * laneH
  const sorted = [...stages]
    .sort((a, b) => a.start.localeCompare(b.start))
    .reduce<Stage[]>((acc, s) => {
      const prev = acc[acc.length - 1]
      if (prev && prev.kind === s.kind && new Date(s.start).getTime() - new Date(prev.end).getTime() < 90_000) acc[acc.length - 1] = { ...prev, end: s.end }
      else acc.push(s)
      return acc
    }, [])
  const ticks: number[] = []
  const first = new Date(t0)
  first.setMinutes(0, 0, 0)
  for (let tt = first.getTime() + 3600_000; tt < t1; tt += 3600_000) ticks.push(tt)
  const every = width < 520 ? 2 : 1
  const id = useId()

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} aria-label={t.sleep.stages}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              {LANES.map((k, i) => (
                <stop key={k} offset={`${((i + 0.5) / 4) * 100}%`} stopColor={STAGE_COLOR[k]} />
              ))}
            </linearGradient>
          </defs>
          {LANES.map((k, i) => (
            <g key={k}>
              <line x1={padL} x2={width} y1={(i + 0.5) * laneH} y2={(i + 0.5) * laneH} stroke="var(--color-ink)" strokeOpacity={0.05} />
              <text x={0} y={(i + 0.5) * laneH + 4} className="fill-muted-foreground text-[11px]">
                {t.sleep.stage[k]}
              </text>
            </g>
          ))}
          <path
            d={sorted
              .map((s, i) => {
                const a = x(new Date(s.start).getTime())
                const b = x(new Date(s.end).getTime())
                const y = ly(s.kind)
                return `${i === 0 ? "M" : "L"}${a.toFixed(1)},${y}L${b.toFixed(1)},${y}`
              })
              .join("")}
            fill="none"
            stroke={`url(#${id})`}
            strokeOpacity={0.55}
            strokeWidth={1.5}
          />
          {sorted.map((s, i) => {
            const a = x(new Date(s.start).getTime())
            const b = x(new Date(s.end).getTime())
            return (
              <rect
                key={i}
                x={a}
                y={ly(s.kind) - 7}
                width={Math.max(2, b - a)}
                height={14}
                rx={4}
                fill={STAGE_COLOR[s.kind]}
                opacity={hover == null || hover === i ? 1 : 0.4}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
              />
            )
          })}
          {ticks.map((tt, i) =>
            i % every === 0 ? (
              <text key={tt} x={x(tt)} y={height - 4} textAnchor="middle" className="fill-muted-foreground text-[10px]">
                {f.hour(tt)}
              </text>
            ) : null,
          )}
        </svg>
      )}
      {hover != null && sorted[hover] && (
        <Tip x={x((new Date(sorted[hover].start).getTime() + new Date(sorted[hover].end).getTime()) / 2)} y={ly(sorted[hover].kind) - 6} width={width}>
          <span className="font-medium">{t.sleep.stage[sorted[hover].kind]}</span>
          <span className="num ml-2 text-muted-foreground">
            {f.time(sorted[hover].start)}–{f.time(sorted[hover].end)} · {f.dur((new Date(sorted[hover].end).getTime() - new Date(sorted[hover].start).getTime()) / 60000)}
          </span>
        </Tip>
      )}
    </div>
  )
}

export function StageRow({ kind, minutes, total, typical, max }: { kind: string; minutes: number; total: number; typical: Range; max: number }) {
  const { t, f } = useI18n()
  const pos = (m: number) => `${Math.min(100, (m / max) * 100)}%`
  const inRange = typical ? minutes >= typical[0] && minutes <= typical[1] : null
  return (
    <div className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex items-center gap-2 text-sm">
          <span className="size-2 rounded-full" style={{ background: STAGE_COLOR[kind] }} />
          {t.sleep.stage[kind]}
          <span className="num text-muted-foreground text-xs">{total ? Math.round((minutes / total) * 100) : 0} %</span>
        </span>
        <span className="num font-medium text-sm">{f.durShort(minutes)}</span>
      </div>
      <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-ink/[0.05]" title={typical ? `${f.durShort(typical[0])}–${f.durShort(typical[1])}` : undefined}>
        {typical && <div className="absolute inset-y-0 bg-ink/[0.12]" style={{ left: pos(typical[0]), width: `calc(${pos(typical[1])} - ${pos(typical[0])})` }} />}
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: pos(minutes), background: STAGE_COLOR[kind], opacity: inRange === false ? 0.75 : 1 }} />
        {typical && (
          <>
            <div className="absolute inset-y-0 w-0.5 bg-ink/60" style={{ left: pos(typical[0]) }} />
            <div className="absolute inset-y-0 w-0.5 bg-ink/60" style={{ left: pos(typical[1]) }} />
          </>
        )}
      </div>
    </div>
  )
}

export function TrendLine({ points, lo, hi, mean, color, unit, height = 120, digits = 0 }: { points: [string, number | null][]; lo: number | null; hi: number | null; mean: number | null; color: string; unit: string; height?: number; digits?: number }) {
  const { f } = useI18n()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const pad = { t: 10, b: 20, l: 2, r: 34 }
  const values = points.map((p) => p[1]).filter((v): v is number => v != null)
  const all = [...values, ...(lo != null ? [lo] : []), ...(hi != null ? [hi] : []), ...(mean != null ? [mean] : [])]
  const min = all.length ? Math.min(...all) : 0
  const labLo = values.length ? Math.min(...values) : null
  const labHi = values.length && Math.max(...values) !== Math.min(...values) ? Math.max(...values) : null
  const max = all.length ? Math.max(...all) : 1
  const m = (max - min) * 0.18 || 1
  const y0 = min - m
  const y1 = max + m
  const w = Math.max(0, width - pad.l - pad.r)
  const h = height - pad.t - pad.b
  const x = (i: number) => pad.l + (points.length <= 1 ? w / 2 : (i / (points.length - 1)) * w)
  const y = (v: number) => pad.t + (1 - (v - y0) / (y1 - y0)) * h
  let d = ""
  let pen = false
  points.forEach(([, v], i) => {
    if (v == null) {
      pen = false
      return
    }
    d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`
    pen = true
  })
  const fmtV = (v: number | null) => (v == null ? "—" : digits ? f.n1(v) : f.n0(v))
  const labelEvery = Math.max(1, Math.ceil(points.length / 6))
  const hv = hover != null ? points[hover] : null
  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          className="touch-none"
          onPointerMove={(e) => {
            const r = (e.clientX - e.currentTarget.getBoundingClientRect().left - pad.l) / (w || 1)
            setHover(Math.max(0, Math.min(points.length - 1, Math.round(r * (points.length - 1)))))
          }}
          onPointerLeave={() => setHover(null)}
        >
          {lo != null && hi != null && <rect x={pad.l} width={w} y={y(hi)} height={Math.max(1, y(lo) - y(hi))} fill="var(--color-ink)" fillOpacity={0.045} />}
          {(lo ?? labLo) != null && (hi ?? labHi) != null && (
            <>
              <text x={width - 2} y={y((hi ?? labHi)!) + 3} textAnchor="end" className="num fill-muted-foreground text-[10px]">
                {fmtV(hi ?? labHi)}
              </text>
              <text x={width - 2} y={y((lo ?? labLo)!) + 3} textAnchor="end" className="num fill-muted-foreground text-[10px]">
                {fmtV(lo ?? labLo)}
              </text>
            </>
          )}
          {mean != null && <line x1={pad.l} x2={pad.l + w} y1={y(mean)} y2={y(mean)} stroke="var(--color-ink)" strokeOpacity={0.14} strokeDasharray="2 4" />}
          <path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
          {points.map(([, v], i) =>
            v != null && lo != null && hi != null && (v < lo || v > hi) && points.length <= 45 ? <circle key={i} cx={x(i)} cy={y(v)} r={2.5} fill="var(--color-mid)" /> : null,
          )}
          {hover != null && hv?.[1] != null && (
            <>
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + h} stroke="var(--color-ink)" strokeOpacity={0.15} />
              <circle cx={x(hover)} cy={y(hv[1])} r={4} fill="var(--color-background)" stroke={color} strokeWidth={2} />
            </>
          )}
          {points.map(([dd], i) =>
            i % labelEvery === 0 ? (
              <text key={dd} x={x(i)} y={height - 4} textAnchor={i === 0 ? "start" : "middle"} className="fill-muted-foreground text-[10px]">
                {points.length > 14 ? f.shortDay(dd) : f.weekday(dd)}
              </text>
            ) : null,
          )}
        </svg>
      )}
      {hv && hover != null && (
        <Tip x={x(hover)} y={hv[1] != null ? y(hv[1]) : pad.t + h / 2} width={width}>
          <span className="text-muted-foreground">{f.day(hv[0])}</span>
          <span className="num ml-2 font-medium">
            {fmtV(hv[1])} {unit}
          </span>
        </Tip>
      )}
    </div>
  )
}

export function NightBars({ nights, goal, selected, onSelect, height = 160 }: { nights: NightRow[]; goal: number; selected?: string; onSelect?: (d: string) => void; height?: number }) {
  const { f, t } = useI18n()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const padB = 20
  const h = height - padB - 8
  const max = Math.max(goal * 1.2, ...nights.map((n) => (n.asleep ?? 0) + (n.awake ?? 0)))
  const slot = width / Math.max(1, nights.length)
  const bw = Math.max(3, Math.min(16, slot * 0.56))
  const y = (m: number) => 8 + h - (m / max) * h
  const every = Math.max(1, Math.ceil(nights.length / 8))
  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} onPointerLeave={() => setHover(null)}>
          <line x1={0} x2={width} y1={y(goal)} y2={y(goal)} stroke="var(--color-sleep)" strokeOpacity={0.5} strokeDasharray="3 4" />
          <text x={width} y={y(goal) - 5} textAnchor="end" className="fill-muted-foreground text-[10px]">
            {t.sleep.goalLine} {f.durShort(goal)}
          </text>
          {nights.map((n, i) => {
            const cx = i * slot + slot / 2
            const active = hover === i || selected === n.date
            if (n.asleep == null) return <rect key={n.date} x={cx - bw / 2} y={8 + h - 2} width={bw} height={2} rx={1} fill="var(--color-ink)" fillOpacity={0.1} />
            const staged = (n.deep ?? 0) + (n.rem ?? 0) + (n.light ?? 0)
            const parts: [number, string][] = staged
              ? [
                  [n.deep ?? 0, STAGE_COLOR.deep],
                  [n.rem ?? 0, STAGE_COLOR.rem],
                  [n.light ?? 0, STAGE_COLOR.light],
                  [n.awake ?? 0, STAGE_COLOR.awake],
                ]
              : [[n.asleep, STAGE_COLOR.light]]
            let acc = 0
            return (
              <g key={n.date} onPointerEnter={() => setHover(i)} onClick={() => onSelect?.(n.date)} className={onSelect ? "cursor-pointer" : undefined} opacity={hover == null ? 1 : active ? 1 : 0.42}>
                <rect x={i * slot} y={0} width={slot} height={height} fill="transparent" />
                {parts.map(([mm, c], k) => {
                  const top = y(acc + mm)
                  const hh = y(acc) - top
                  acc += mm
                  return mm > 0 ? <rect key={k} x={cx - bw / 2} y={top + 0.5} width={bw} height={Math.max(0, hh - 1)} rx={Math.min(2.5, bw / 3)} fill={c} /> : null
                })}
              </g>
            )
          })}
          {nights.map((n, i) =>
            i % every === 0 || n.date === selected ? (
              <text key={n.date} x={i * slot + slot / 2} y={height - 4} textAnchor="middle" className={n.date === selected ? "fill-foreground font-semibold text-[10px]" : "fill-muted-foreground text-[10px]"}>
                {nights.length > 14 ? f.dayNum(n.date) : f.weekday(n.date)}
              </text>
            ) : null,
          )}
        </svg>
      )}
      {hover != null && nights[hover]?.asleep != null && (
        <Tip x={hover * slot + slot / 2} y={y((nights[hover].asleep ?? 0) + (nights[hover].awake ?? 0))} width={width}>
          <div className="text-muted-foreground">{f.day(nights[hover].date)}</div>
          <div className="num font-medium">
            {f.dur(nights[hover].asleep)} · {f.clock(nights[hover].bed)}–{f.clock(nights[hover].wake)}
          </div>
        </Tip>
      )}
    </div>
  )
}

export function LoadChart({ days, height = 180 }: { days: LoadDay[]; height?: number }) {
  const { f, t } = useI18n()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const padB = 20
  const h = height - padB - 8
  const slot = width / Math.max(1, days.length)
  const bw = Math.max(3, Math.min(14, slot * 0.5))
  const y = (v: number) => 8 + h - (v / 112) * h
  const next = (i: number) => days[i + 1]?.recovery ?? null
  let line = ""
  let pen = false
  days.forEach((_, i) => {
    const r = next(i)
    if (r == null) {
      pen = false
      return
    }
    line += `${pen ? "L" : "M"}${(i * slot + slot / 2).toFixed(1)},${y(r).toFixed(1)}`
    pen = true
  })
  const every = Math.max(1, Math.ceil(days.length / 8))
  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} onPointerLeave={() => setHover(null)}>
          {[34, 67].map((v) => (
            <line key={v} x1={0} x2={width} y1={y(v)} y2={y(v)} stroke="var(--color-ink)" strokeOpacity={0.05} />
          ))}
          {days.map((d, i) => (
            <g key={d.date} onPointerEnter={() => setHover(i)}>
              <rect x={i * slot} y={0} width={slot} height={height} fill="transparent" />
              {d.effort != null && (
                <rect x={i * slot + slot / 2 - bw / 2} y={y(d.effort)} width={bw} height={Math.max(1, y(0) - y(d.effort))} rx={Math.min(3, bw / 3)} fill={i === days.length - 1 ? "var(--color-brand-2)" : "var(--color-ink)"} opacity={i === days.length - 1 ? 1 : hover === i ? 0.32 : 0.16} />
              )}
            </g>
          ))}
          <path d={line} fill="none" stroke="var(--color-ink)" strokeOpacity={0.9} strokeWidth={2} strokeLinejoin="round" />
          {days.map((d, i) => {
            const r = next(i)
            return r != null && days.length <= 31 ? <circle key={d.date} cx={i * slot + slot / 2} cy={y(r)} r={hover === i ? 5 : 3.5} fill={recoveryColor(r)} stroke="var(--color-background)" strokeWidth={1.5} /> : null
          })}
          {days.map((d, i) =>
            i % every === 0 ? (
              <text key={d.date} x={i * slot + slot / 2} y={height - 4} textAnchor="middle" className="fill-muted-foreground text-[10px]">
                {days.length > 14 ? f.dayNum(d.date) : f.weekday(d.date)}
              </text>
            ) : null,
          )}
        </svg>
      )}
      {hover != null && days[hover] && (
        <Tip x={hover * slot + slot / 2} y={y(Math.max(days[hover].effort ?? 0, next(hover) ?? 0))} width={width}>
          <div className="text-muted-foreground">{f.day(days[hover].date)}</div>
          <div className="num flex gap-3">
            <span>
              {t.scores.effort} <b className="text-[var(--color-brand-2)]">{f.n0(days[hover].effort)}</b>
            </span>
            <span>
              {t.scores.recovery} <b style={{ color: recoveryColor(next(hover)) }}>{f.n0(next(hover))}</b>
            </span>
          </div>
        </Tip>
      )}
    </div>
  )
}

export function Gauge({ ratio, size = 168 }: { ratio: number | null; size?: number }) {
  const r = size / 2 - 10
  const cx = size / 2
  const cy = size / 2 + 2
  const min = 0.4
  const max = 2
  const ang = (v: number) => Math.PI * (1 - (Math.min(max, Math.max(min, v)) - min) / (max - min))
  const pt = (v: number, rr = r) => [cx + rr * Math.cos(ang(v)), cy - rr * Math.sin(ang(v))]
  const arc = (a: number, b: number, c: string) => {
    const [x1, y1] = pt(a)
    const [x2, y2] = pt(b)
    return <path d={`M${x1},${y1} A${r},${r} 0 0 1 ${x2},${y2}`} stroke={c} strokeWidth={6} fill="none" />
  }
  const n = ratio != null ? pt(ratio, r) : null
  return (
    <svg width={size} height={size / 2 + 10} viewBox={`0 0 ${size} ${size / 2 + 10}`} aria-hidden>
      {arc(min, 0.8, "color-mix(in srgb, var(--color-ink) 18%, transparent)")}
      {arc(0.8, 1.3, "var(--color-good)")}
      {arc(1.3, 1.5, "var(--color-mid)")}
      {arc(1.5, max, "var(--color-low)")}
      {n && <circle cx={n[0]} cy={n[1]} r={7} fill="var(--color-background)" stroke="var(--color-ink)" strokeWidth={2.5} />}
    </svg>
  )
}

export function Meter({ value, lo, hi, color }: { value: number | null; lo: number | null; hi: number | null; color: string }) {
  if (value == null || lo == null || hi == null) return <div className="h-[3px] rounded-full bg-ink/[0.07]" />
  const span = Math.max(hi - lo, 0.001) * 1.6
  const min = lo - span
  const max = hi + span
  const p = (v: number) => `${Math.max(1, Math.min(99, ((v - min) / (max - min)) * 100))}%`
  return (
    <div className="relative h-[3px] rounded-full bg-ink/[0.07]">
      <div className="absolute inset-y-0 rounded-full bg-ink/25" style={{ left: p(lo), width: `calc(${p(hi)} - ${p(lo)})` }} />
      <div className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-[3px] ring-background" style={{ left: p(value), background: color }} />
    </div>
  )
}
