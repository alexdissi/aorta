import { useQueryClient } from "@tanstack/react-query"
import { LogOut, Monitor, Moon, Settings, Sun } from "lucide-react"
import type { ReactElement } from "react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu"
import { toastManager } from "@/components/ui/toast"
import { useI18n, type Locale } from "@/i18n"
import { api, type Session } from "@/lib/api"
import { navigate } from "@/lib/router"
import { useTheme, type Theme } from "@/lib/theme"
import { cn } from "@/lib/utils"

function Segment<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; icon?: typeof Sun }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-md bg-ink/[0.05] p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          aria-label={o.icon ? o.label : undefined}
          title={o.icon ? o.label : undefined}
          onClick={() => onChange(o.value)}
          className={cn(
            "grid h-6 min-w-7 place-items-center rounded-[5px] px-1.5 text-xs transition-colors",
            value === o.value ? "bg-popover text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.icon ? <o.icon className="size-3.5" strokeWidth={1.75} /> : o.label}
        </button>
      ))}
    </div>
  )
}

export function UserAvatar({ session, className }: { session: Session; className?: string }) {
  const name = session.profile?.name ?? session.profile?.givenName ?? ""
  return (
    <Avatar className={className}>
      {session.profile?.picture && <AvatarImage src={session.profile.picture} referrerPolicy="no-referrer" />}
      <AvatarFallback className="text-[10px]">{name.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  )
}

export function AccountMenu({ session, trigger, side = "top", align = "start" }: { session: Session; trigger: ReactElement; side?: "top" | "bottom"; align?: "start" | "end" }) {
  const { t, prefs, setPrefs } = useI18n()
  const [theme, setTheme] = useTheme()
  const qc = useQueryClient()

  const setLocale = async (locale: Locale) => {
    const prev = prefs.locale
    setPrefs({ locale })
    try {
      await api.saveSettings({ locale })
      qc.invalidateQueries({ queryKey: ["settings"] })
      qc.invalidateQueries({ queryKey: ["dashboard"] })
    } catch (e) {
      setPrefs({ locale: prev })
      toastManager.add({ title: (e as Error).message, type: "error" })
    }
  }

  const signOut = async () => {
    await api.signOut().catch(() => null)
    qc.clear()
    localStorage.removeItem("pulse-cache-v2")
    window.location.replace("/")
  }

  return (
    <Menu>
      <MenuTrigger render={trigger} />
      <MenuPopup side={side} align={align} sideOffset={6} className="w-64">
        <div className="flex items-center gap-2.5 px-2 pt-1.5 pb-2.5">
          <UserAvatar session={session} className="size-8" />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm">{session.profile?.name ?? session.profile?.givenName}</div>
            {session.profile?.email && <div className="truncate text-muted-foreground text-xs">{session.profile.email}</div>}
          </div>
        </div>
        <MenuSeparator />
        <div className="flex items-center justify-between gap-3 px-2 py-1.5 text-sm">
          <span className="text-muted-foreground">{t.settings.theme}</span>
          <Segment<Theme>
            label={t.settings.theme}
            value={theme}
            onChange={setTheme}
            options={[
              { value: "system", label: t.settings.themeSystem, icon: Monitor },
              { value: "light", label: t.settings.themeLight, icon: Sun },
              { value: "dark", label: t.settings.themeDark, icon: Moon },
            ]}
          />
        </div>
        <div className="flex items-center justify-between gap-3 px-2 py-1.5 text-sm">
          <span className="text-muted-foreground">{t.settings.lang}</span>
          <Segment<Locale>
            label={t.settings.lang}
            value={prefs.locale}
            onChange={setLocale}
            options={[
              { value: "fr", label: "FR" },
              { value: "en", label: "EN" },
            ]}
          />
        </div>
        <MenuSeparator />
        <MenuItem onClick={() => navigate("/settings")}>
          <Settings strokeWidth={1.75} />
          {t.nav.settings}
        </MenuItem>
        <MenuItem onClick={signOut}>
          <LogOut strokeWidth={1.75} />
          {t.common.signOut}
        </MenuItem>
      </MenuPopup>
    </Menu>
  )
}

