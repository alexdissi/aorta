import { createContext, useContext, useMemo, useState, type ReactNode } from "react"
import { en } from "./en"
import { fr, type Messages } from "./fr"

export type Locale = "fr" | "en"
export type Clock = "24h" | "12h"
export type Distance = "km" | "mi"

export interface Prefs {
  locale: Locale
  clock: Clock
  distance: Distance
}

type N = number | null | undefined

function readPrefs(): Prefs {
  try {
    const raw = localStorage.getItem("pulse-prefs")
    if (raw) return JSON.parse(raw) as Prefs
  } catch {
    return { locale: "fr", clock: "24h", distance: "km" }
  }
  const nav = navigator.language?.toLowerCase() ?? "fr"
  return { locale: nav.startsWith("fr") ? "fr" : "en", clock: nav.startsWith("en-us") ? "12h" : "24h", distance: nav.startsWith("en-us") ? "mi" : "km" }
}

function makeFormat(p: Prefs) {
  const tag = p.locale === "fr" ? "fr-FR" : "en-GB"
  const nf0 = new Intl.NumberFormat(tag, { maximumFractionDigits: 0 })
  const nf1 = new Intl.NumberFormat(tag, { maximumFractionDigits: 1, minimumFractionDigits: 0 })
  const h = p.locale === "fr" ? " h " : "h "
  const date = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(tag, opts)
  const day = date({ weekday: "short", day: "numeric", month: "short" })
  const longDay = date({ weekday: "long", day: "numeric", month: "long" })
  const shortDay = date({ day: "numeric", month: "short" })
  const weekday = date({ weekday: "narrow" })
  const time = date({ hour: "numeric", minute: "2-digit", hour12: p.clock === "12h" })
  const parseDay = (ymd: string) => {
    const [y, m, d] = ymd.split("-").map(Number)
    return new Date(y, m - 1, d, 12)
  }
  const fmt = {
    n0: (v: N) => (v == null ? "—" : nf0.format(v)),
    n1: (v: N) => (v == null ? "—" : nf1.format(v)),
    signed: (v: N, digits = 0) => {
      if (v == null) return "—"
      const s = (digits ? nf1 : nf0).format(Math.abs(v))
      if (/^0([.,]0)?$/.test(s)) return "0"
      return `${v > 0 ? "+" : "−"}${s}`
    },
    dur: (v: N) => {
      if (v == null) return "—"
      const m = Math.round(Math.abs(v))
      const hh = Math.floor(m / 60)
      return hh ? `${hh}${h}${String(m % 60).padStart(2, "0")}` : `${m} min`
    },
    durShort: (v: N) => {
      if (v == null) return "—"
      const m = Math.round(Math.abs(v))
      const hh = Math.floor(m / 60)
      return hh ? `${hh}${h}${String(m % 60).padStart(2, "0")}` : `${m} min`
    },
    decimals: (s: string) => (p.locale === "fr" ? s.replace(/(\d)\.(\d)/g, "$1,$2").replace(/(\d)%/g, "$1 %") : s),
    speed: (km: N, minutes: N) => (km == null || !minutes ? null : p.distance === "mi" ? `${nf1.format((km * 0.621371) / (minutes / 60))} mph` : `${nf1.format(km / (minutes / 60))} km/h`),
    clock: (hhmm: string | null | undefined) => {
      if (!hhmm) return "—"
      const [hh, mm] = hhmm.split(":").map(Number)
      return time.format(new Date(2000, 0, 1, hh, mm))
    },
    time: (iso: string) => time.format(new Date(iso)),
    hour: (t: number) => (p.clock === "12h" ? `${((new Date(t).getHours() + 11) % 12) + 1}${new Date(t).getHours() < 12 ? "a" : "p"}` : `${new Date(t).getHours()}h`),
    day: (ymd: string) => day.format(parseDay(ymd)),
    longDay: (ymd: string) => longDay.format(parseDay(ymd)),
    shortDay: (ymd: string) => shortDay.format(parseDay(ymd)),
    weekday: (ymd: string) => weekday.format(parseDay(ymd)),
    dayNum: (ymd: string) => String(Number(ymd.slice(8))),
    distance: (km: N) => (km == null ? "—" : p.distance === "mi" ? `${nf1.format(km * 0.621371)} mi` : `${nf1.format(km)} km`),
    pace: (pace: string | null) => {
      if (!pace) return null
      if (p.distance === "km") return pace
      const [m, rest] = pace.split(":")
      const secs = (Number(m) * 60 + Number(rest.slice(0, 2))) / 0.621371
      return `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, "0")} /mi`
    },
    parseDay,
  }
  return fmt
}

export type Format = ReturnType<typeof makeFormat>

interface Ctx {
  t: Messages
  f: Format
  prefs: Prefs
  setPrefs: (p: Partial<Prefs>) => void
  ago: (iso: string | null | undefined) => string
}

const I18nContext = createContext<Ctx | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [prefs, setState] = useState<Prefs>(readPrefs)
  const value = useMemo<Ctx>(() => {
    const t = prefs.locale === "fr" ? fr : en
    const f = makeFormat(prefs)
    document.documentElement.lang = prefs.locale
    return {
      t,
      f,
      prefs,
      setPrefs: (p) =>
        setState((cur) => {
          const next = { ...cur, ...p }
          if (next.locale === cur.locale && next.clock === cur.clock && next.distance === cur.distance) return cur
          try {
            localStorage.setItem("pulse-prefs", JSON.stringify(next))
          } catch {
            return next
          }
          return next
        }),
      ago: (iso) => {
        if (!iso) return t.common.ago.never
        const s = (Date.now() - new Date(iso).getTime()) / 1000
        if (s < 45) return t.common.ago.now
        if (s < 3600) return t.common.ago.min(Math.round(s / 60))
        if (s < 86400) return t.common.ago.h(Math.round(s / 3600))
        return t.common.ago.d(Math.round(s / 86400))
      },
    }
  }, [prefs])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const c = useContext(I18nContext)
  if (!c) throw new Error("useI18n outside I18nProvider")
  return c
}
