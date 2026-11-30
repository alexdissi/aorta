import { AlertTriangle, Info, Sparkles, Thermometer, TrendingDown, TrendingUp } from "lucide-react"
import { tone } from "@/components/viz"
import type { Format } from "@/i18n"
import type { Messages } from "@/i18n/fr"
import type { Pattern, Signal } from "@/lib/api"
import { useI18n } from "@/i18n"

export function signalText(t: Messages, f: Format, s: Signal) {
  const v = (k: string) => s[k] as number | null
  switch (s.key) {
    case "illness":
      return { title: t.signals.illness.title, body: t.signals.illness.body(v("markers") ?? 2) }
    case "hrvDown":
      return { title: t.signals.hrvDown.title, body: t.signals.hrvDown.body(f.n0(v("avg")), f.n0(v("baseline"))) }
    case "hrvUp":
      return { title: t.signals.hrvUp.title, body: t.signals.hrvUp.body(f.signed(v("pct")), f.n0(v("avg"))) }
    case "sleepDebt":
      return { title: t.signals.sleepDebt.title(f.durShort(v("minutes"))), body: t.signals.sleepDebt.body(v("nights") ?? 7, f.dur(v("minutes"))) }
    case "overload":
      return { title: t.signals.overload.title, body: t.signals.overload.body(f.n1(v("ratio"))) }
    case "detraining":
      return { title: t.signals.detraining.title, body: t.signals.detraining.body(f.n1(v("ratio"))) }
    case "irregular":
      return { title: t.signals.irregular.title, body: t.signals.irregular.body(f.n0(v("sd"))) }
    case "spo2":
      return { title: t.signals.spo2.title, body: t.signals.spo2.body(f.n1(v("value"))) }
  }
}

export function patternText(t: Messages, f: Format, p: Pattern) {
  const pos = p.delta > 0
  switch (p.key) {
    case "sleepHrv":
      return { title: t.patterns.sleepHrv.title, detail: t.patterns.sleepHrv.detail(f.n0(p.a), f.n0(p.b)), effect: `${f.signed(p.pct)} %`, positive: pos }
    case "earlyBed":
      return { title: t.patterns.earlyBed.title, detail: t.patterns.earlyBed.detail(f.n0(p.a), f.n0(p.b)), effect: `${f.signed(p.delta)} pts`, positive: pos }
    case "effortRecovery":
      return { title: pos ? t.patterns.effortRecoveryPos : t.patterns.effortRecoveryNeg, detail: t.patterns.effortRecovery(f.n0(p.a), f.n0(p.b)), effect: `${f.signed(p.delta)} pts`, positive: pos }
    case "stepsEfficiency":
      return { title: pos ? t.patterns.stepsPos : t.patterns.stepsNeg, detail: t.patterns.steps(f.n1(p.a), f.n1(p.b)), effect: `${f.signed(p.delta, 1)} pt`, positive: pos }
    case "activeSleep":
      return { title: pos ? t.patterns.activePos : t.patterns.activeNeg, detail: t.patterns.active(f.dur(p.a), f.dur(p.b)), effect: `${f.signed(p.delta)} min`, positive: pos }
    case "socialJetlag":
      return { title: t.patterns.jetlag.title, detail: t.patterns.jetlag.detail(f.dur(Math.abs(p.delta))), effect: f.durShort(Math.abs(p.delta)), positive: false }
  }
}

const signalIcon = { illness: Thermometer, hrvUp: Sparkles, detraining: Info, irregular: Info } as Record<string, typeof Info>

export function SignalList({ signals }: { signals: Signal[] }) {
  const { t, f } = useI18n()
  return (
    <ul className="divide-y">
      {signals.map((s) => {
        const c = signalText(t, f, s)
        const Icon = signalIcon[s.key] ?? AlertTriangle
        return (
          <li key={s.key} className="flex gap-4 py-4 first:pt-0">
            <Icon className="mt-0.5 size-[18px] shrink-0" style={{ color: tone[s.tone] }} strokeWidth={1.75} />
            <div>
              <div className="font-medium text-[15px]">{c.title}</div>
              <p className="mt-1 max-w-[62ch] text-pretty text-muted-foreground text-sm leading-relaxed">{c.body}</p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function PatternList({ patterns }: { patterns: Pattern[] }) {
  const { t, f } = useI18n()
  return (
    <ul className="divide-y">
      {patterns.map((p) => {
        const c = patternText(t, f, p)
        const color = c.positive ? "var(--color-good)" : "var(--color-mid)"
        return (
          <li key={p.key} className="grid grid-cols-[auto_1fr_auto] items-start gap-x-4 py-4 first:pt-0">
            {c.positive ? <TrendingUp className="mt-0.5 size-[18px]" style={{ color }} strokeWidth={1.75} /> : <TrendingDown className="mt-0.5 size-[18px]" style={{ color }} strokeWidth={1.75} />}
            <div>
              <div className="font-medium text-[15px]">{c.title}</div>
              <p className="mt-1 text-muted-foreground text-sm">{c.detail}</p>
              <p className="mt-1 text-muted-foreground/70 text-xs">{t.patterns.sample(p.nA, p.nB)}</p>
            </div>
            <span className="num font-medium text-sm" style={{ color }}>
              {c.effect}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
