import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Activity, BedDouble, ChevronsUpDown, CircleUserRound, Globe, HeartPulse, Hourglass, KeyRound, Sparkle, RefreshCw, Sun, Target } from "lucide-react"
import type { ReactNode } from "react"
import { Mark } from "@/components/logo"
import { AccountMenu, UserAvatar } from "@/app/account-menu"
import { Spinner } from "@/components/ui/spinner"
import { toastManager } from "@/components/ui/toast"
import { useI18n } from "@/i18n"
import { api, type Dashboard, type Session } from "@/lib/api"
import { Link, useLocation } from "@/lib/router"
import { cn } from "@/lib/utils"

export const ROUTES = [
  { path: "/", key: "today", icon: Sun },
  { path: "/sleep", key: "sleep", icon: BedDouble },
  { path: "/recovery", key: "recovery", icon: HeartPulse },
  { path: "/activity", key: "activity", icon: Activity },
  { path: "/longevity", key: "longevity", icon: Hourglass },
] as const

export const SETTINGS = [
  { path: "/settings#goals", key: "goals", icon: Target },
  { path: "/settings#profile", key: "profile", icon: CircleUserRound },
  { path: "/settings#language", key: "language", icon: Globe },
  { path: "/settings#ai", key: "claude", icon: Sparkle },
  { path: "/settings#account", key: "account", icon: KeyRound },
] as const

function NavItem({ to, active, icon: Icon, children }: { to: string; active: boolean; icon: typeof Sun; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg px-2.5 py-[7px] text-[14px] transition-colors duration-150",
        active ? "bg-ink/[0.06] text-foreground" : "text-sidebar-foreground hover:bg-ink/[0.03] hover:text-foreground",
      )}
    >
      <Icon className={cn("size-[18px]", active ? "text-[var(--color-brand-2)]" : "opacity-70")} strokeWidth={1.75} />
      {children}
    </Link>
  )
}

export function Shell({ session, data, children }: { session: Session; data?: Dashboard; children: ReactNode }) {
  const { t, ago } = useI18n()
  const { path, params, hash } = useLocation()
  const qc = useQueryClient()
  const qs = params.get("date") ? `?date=${params.get("date")}` : ""
  const sync = useMutation({
    mutationFn: api.sync,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }),
    onError: (e) => toastManager.add({ title: t.common.syncNow, description: (e as Error).message, type: "error" }),
  })
  const running = data?.sync.status === "running" || sync.isPending
  const name = session.profile?.givenName ?? session.profile?.name ?? ""

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-sidebar px-4 py-5 lg:flex">
        <Link to={`/${qs}`} className="flex items-center gap-2.5 px-2">
          <span className="grid size-8 place-items-center rounded-[10px] bg-[#16131a] ring-1 ring-ink/[0.06]">
            <Mark size={20} />
          </span>
          <span className="font-semibold tracking-tight">Aorta</span>
          {data?.demo && <span className="ml-auto rounded-md border px-1.5 py-0.5 text-[11px] text-muted-foreground">{t.common.demo}</span>}
        </Link>

        <nav className="mt-8 flex flex-col gap-0.5" aria-label={t.nav.health}>
          <div className="mb-1.5 px-2.5 text-[11px] text-muted-foreground/80">{t.nav.health}</div>
          {ROUTES.map((r) => (
            <NavItem key={r.key} to={r.path + qs} active={path === r.path} icon={r.icon}>
              {t.nav[r.key]}
            </NavItem>
          ))}
        </nav>

        <nav className="mt-7 flex flex-col gap-0.5" aria-label={t.nav.settings}>
          <div className="mb-1.5 px-2.5 text-[11px] text-muted-foreground/80">{t.nav.settings}</div>
          {SETTINGS.map((r) => (
            <NavItem key={r.key} to={r.path} active={path === "/settings" && (hash || "goals") === r.path.split("#")[1]} icon={r.icon}>
              {t.settings[`${r.key}Nav`]}
            </NavItem>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-1 border-t pt-4">
          <button
            type="button"
            onClick={() => sync.mutate()}
            disabled={running || data?.demo}
            className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[13px] text-muted-foreground transition-colors hover:bg-ink/[0.03] hover:text-foreground disabled:pointer-events-none"
          >
            {running ? <Spinner className="size-[18px]" /> : <RefreshCw className="size-[18px] opacity-70" strokeWidth={1.75} />}
            {running ? t.common.syncing : t.common.syncedAgo(ago(data?.sync.lastSuccessAt))}
          </button>
          <AccountMenu
            session={session}
            trigger={
              <button type="button" className="flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-ink/[0.03] data-popup-open:bg-ink/[0.05]">
                <UserAvatar session={session} className="size-[22px]" />
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-[13px]">{session.profile?.name ?? name}</div>
                  {session.profile?.email && <div className="truncate text-[11px] text-muted-foreground">{session.profile.email}</div>}
                </div>
                <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              </button>
            }
          />
        </div>
      </aside>

      <div className="min-w-0 pb-36 lg:pb-16">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-background/85 px-5 py-3 backdrop-blur-xl lg:hidden">
          <Link to={`/${qs}`} className="flex items-center gap-2">
            <Mark size={20} />
            <span className="font-semibold tracking-tight">Aorta</span>
          </Link>
          {data?.demo && <span className="rounded-md border px-1.5 py-0.5 text-[11px] text-muted-foreground">{t.common.demo}</span>}
          <button type="button" onClick={() => sync.mutate()} disabled={running || data?.demo} className="ml-auto flex items-center gap-1.5 text-muted-foreground text-xs" aria-label={t.common.syncNow}>
            {running ? <Spinner className="size-3.5" /> : <RefreshCw className="size-3.5" />}
            {running ? t.common.syncing : ago(data?.sync.lastSuccessAt)}
          </button>
          <AccountMenu session={session} side="bottom" align="end" trigger={<button type="button" aria-label={t.nav.settings} className="rounded-full"><UserAvatar session={session} className="size-7" /></button>} />
        </header>

        <main className="mx-auto w-full max-w-[1180px] px-5 pt-6 sm:px-8 lg:px-12 lg:pt-10">{children}</main>
      </div>

      <nav className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-around rounded-2xl border bg-popover px-1 py-1.5 shadow-[0_12px_40px_rgb(0_0_0/55%)] lg:hidden">
        {ROUTES.map((r) => {
          const active = path === r.path
          return (
            <Link key={r.key} to={r.path + qs} aria-current={active ? "page" : undefined} className={cn("flex min-w-14 flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] transition-colors", active ? "text-foreground" : "text-muted-foreground")}>
              <r.icon className={cn("size-5", active && "text-[var(--color-brand-2)]")} strokeWidth={active ? 2 : 1.6} />
              {t.nav[r.key]}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

export function PageHeader({ title, date, latest, actions }: { title: string; date?: string; latest?: string | null; actions?: ReactNode }) {
  const { t, f } = useI18n()
  const isLatest = !date || date === latest
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="font-semibold text-[28px] tracking-[-0.025em] sm:text-[32px]">{title}</h1>
        {date && (
          <p className="mt-1 text-muted-foreground text-sm first-letter:uppercase">
            {isLatest && title !== t.common.today ? `${t.common.today} · ${f.longDay(date)}` : f.longDay(date)}
          </p>
        )}
      </div>
      {actions}
    </div>
  )
}

export function Section({ title, hint, action, children, className }: { title: string; hint?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("mt-12 border-t pt-7", className)}>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-semibold text-[17px] tracking-[-0.01em]">{title}</h2>
          {hint && <p className="mt-0.5 text-muted-foreground text-[13px]">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Fact({ label, value, status, statusTone, hint }: { label: string; value: ReactNode; status?: string | null; statusTone?: string; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-muted-foreground text-[13px]">{label}</div>
      <div className="num mt-1.5 font-medium text-[22px] tracking-[-0.02em]">{value}</div>
      {status && (
        <div className="mt-1 flex items-center gap-1.5 text-xs" style={{ color: statusTone }}>
          <span className="size-1.5 rounded-full" style={{ background: statusTone }} />
          {status}
        </div>
      )}
      {hint && <div className="mt-1 text-muted-foreground text-xs">{hint}</div>}
    </div>
  )
}
