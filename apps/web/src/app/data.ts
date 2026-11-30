import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { api, HttpError } from "@/lib/api"
import { useI18n } from "@/i18n"
import { navigate, useLocation, withParam } from "@/lib/router"

export const RANGES = [7, 14, 30, 90] as const

const PERIOD_KEY = "aorta-period"
const periodListeners = new Set<(v: number) => void>()

function readPeriod() {
  try {
    const v = Number(localStorage.getItem(PERIOD_KEY))
    return (RANGES as readonly number[]).includes(v) ? v : 14
  } catch {
    return 14
  }
}

export function setPeriod(v: number) {
  try {
    localStorage.setItem(PERIOD_KEY, String(v))
  } catch {
    void 0
  }
  periodListeners.forEach((l) => l(v))
}

export function usePeriod() {
  const [v, set] = useState(readPeriod)
  useEffect(() => {
    periodListeners.add(set)
    return () => {
      periodListeners.delete(set)
    }
  }, [])
  return [v, setPeriod] as const
}

export function useDashboard(range = 30) {
  const qc = useQueryClient()
  const { setPrefs } = useI18n()
  const { params } = useLocation()
  const date = params.get("date")
  const q = useQuery({
    queryKey: ["dashboard", range, date],
    queryFn: () => api.dashboard(range, date),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => {
      const d = query.state.data
      return d && (d.sync.status === "running" || d.sync.status === "never" || d.empty) ? 3000 : 5 * 60_000
    },
  })
  useEffect(() => {
    if (q.error instanceof HttpError && q.error.status === 401) qc.invalidateQueries({ queryKey: ["session"] })
  }, [q.error, qc])
  const s = q.data?.settings
  useEffect(() => {
    if (s) setPrefs({ locale: s.locale, clock: s.clock, distance: s.distanceUnit })
  }, [s, setPrefs])
  return q
}

export function useSelectDate() {
  const { path, params } = useLocation()
  return (date: string | null, latest?: string | null) => navigate(withParam(path, params, "date", date && date !== latest ? date : null), true)
}
