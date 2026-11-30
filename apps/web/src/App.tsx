import { useQuery } from "@tanstack/react-query"
import { Shell } from "@/app/shell"
import { useDashboard, usePeriod } from "@/app/data"
import { Spinner } from "@/components/ui/spinner"
import { useI18n } from "@/i18n"
import { api, type Session } from "@/lib/api"
import { useLocation, useScrollTopOn } from "@/lib/router"
import Activity from "@/pages/activity"
import { FirstSync, PageSkeleton } from "@/pages/common"
import Login from "@/pages/login"
import Longevity from "@/pages/longevity"
import Privacy, { Terms } from "@/pages/privacy"
import Recovery from "@/pages/recovery"
import Settings from "@/pages/settings"
import Sleep from "@/pages/sleep"
import Today from "@/pages/today"

export default function App() {
  const { t } = useI18n()
  const { path } = useLocation()
  const session = useQuery({ queryKey: ["session"], queryFn: api.session, staleTime: 0 })

  if (path === "/privacy") return <Privacy />
  if (path === "/terms") return <Terms />
  if (!session.data) {
    return <div className="grid min-h-dvh place-items-center">{session.isError ? <p className="text-muted-foreground text-sm">{t.common.unreachable}</p> : <Spinner />}</div>
  }
  if (!session.data.signedIn || !session.data.connected) return <Login session={session.data} />
  return <Authed session={session.data} path={path} />
}

function Authed({ session, path }: { session: Session; path: string }) {
  const [period] = usePeriod()
  const q = useDashboard(period)
  useScrollTopOn(path)
  const d = q.data
  const page = (() => {
    if (path.startsWith("/settings")) return <Settings d={d} session={session} />
    if (!d) return <PageSkeleton />
    if (d.empty) return <FirstSync data={d} />
    switch (path) {
      case "/sleep":
        return <Sleep d={d} />
      case "/recovery":
        return <Recovery d={d} />
      case "/activity":
        return <Activity d={d} />
      case "/longevity":
        return <Longevity d={d} />
      default:
        return <Today d={d} />
    }
  })()
  return (
    <Shell session={session} data={d}>
      {page}
    </Shell>
  )
}
