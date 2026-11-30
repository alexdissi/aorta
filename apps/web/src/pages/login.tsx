import { useQueryClient } from "@tanstack/react-query"
import { Lock, Moon, Sparkles, Sun } from "lucide-react"
import { useState } from "react"
import { useI18n } from "@/i18n"
import { api, type Session } from "@/lib/api"
import { Link } from "@/lib/router"
import { useTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"

const copy = {
  fr: {
    title: "Ta santé, lisible par toi et par ton IA",
    lead: "Un compte Google : un tableau de bord chaque matin, et un lien MCP privé pour que Claude, ChatGPT ou Gemini lisent ton sommeil, ta récupération et ton cœur. Lecture seule.",
    google: "Continuer avec Google",
    demo: "Essayer avec des données de démo",
    trust: "Google OAuth · jetons chiffrés · révocable à tout moment",
    notConfigured: "La connexion Google n'est pas configurée sur ce serveur.",
    foot: ["Sommeil", "Récupération", "Cœur", "Activité"],
    panel: "Demande à ton IA comment tu as dormi.",
    chips: ["Claude", "ChatGPT", "Gemini", "MCP"],
    thread: "Fractionné aujourd'hui ?",
    you: "Je peux faire du fractionné aujourd'hui ?",
    answer: ["Oui, mais garde-le ", "modéré", ". Ta récupération est à ", "78", " : VFC à 71 ms, 9 au-dessus de ta normale, et FC au repos à 52. Tu as dormi ", "7 h 42", ", dont 1 h 38 de sommeil profond."],
    metrics: [
      ["Récupération", "Prêt"],
      ["Sommeil", "7 h 42"],
      ["Effort", "Léger"],
    ],
    reply: "Écris un message…",
    privacy: "Confidentialité",
    terms: "Conditions",
  },
  en: {
    title: "Your health, readable by you and your AI",
    lead: "One Google account: a dashboard every morning, and a private MCP link so Claude, ChatGPT or Gemini can read your sleep, recovery and heart data. Read-only.",
    google: "Continue with Google",
    demo: "Try with sample data",
    trust: "Google OAuth · encrypted tokens · revoke anytime",
    notConfigured: "Google sign-in isn't configured on this server.",
    foot: ["Sleep", "Recovery", "Heart", "Activity"],
    panel: "Ask your AI how you slept.",
    chips: ["Claude", "ChatGPT", "Gemini", "MCP"],
    thread: "Intervals today?",
    you: "Can I do intervals today?",
    answer: ["Yes, but keep it ", "moderate", ". Your recovery is at ", "78", ": HRV is 71 ms, 9 above your baseline, and resting heart rate is 52. You slept ", "7h 42m", ", including 1h 38m of deep sleep."],
    metrics: [
      ["Recovery", "Ready"],
      ["Sleep", "7h 42m"],
      ["Strain", "Light"],
    ],
    reply: "Message…",
    privacy: "Privacy",
    terms: "Terms",
  },
}

function GoogleG() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  )
}

function Ring({ v, c, children }: { v: number; c: string; children: string }) {
  return (
    <div className="grid size-10 flex-none place-items-center rounded-full font-semibold text-xs" style={{ background: `radial-gradient(closest-side,#fff 76%,transparent 78% 100%),conic-gradient(${c} ${v}%,#efede6 0)` }}>
      {children}
    </div>
  )
}

const grain =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")"

export default function Login({ session }: { session: Session }) {
  const { prefs, setPrefs } = useI18n()
  const [, setTheme] = useTheme()
  const isDark = () => document.documentElement.classList.contains("dark")
  const c = copy[prefs.locale]
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(() => new URLSearchParams(window.location.search).get("error"))

  const demo = async () => {
    setBusy(true)
    try {
      await api.demo()
      await qc.invalidateQueries({ queryKey: ["session"] })
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(380px,1fr)_minmax(0,1.18fr)] lg:p-3">
      <section className="flex min-w-0 flex-col p-5">
        <div className="flex items-center">
          <div className="flex items-center gap-2.5 font-semibold text-[19px] tracking-[-0.03em]">
            <img src="/icon.svg" alt="" className="size-7" />
            aorta
          </div>
          <div className="ml-auto flex items-center gap-1 text-xs">
            <button type="button" aria-label="Theme" onClick={() => setTheme(isDark() ? "light" : "dark")} className="mr-1 grid size-7 place-items-center rounded-md text-muted-foreground hover:text-foreground">
              <Sun className="hidden size-4 dark:block" />
              <Moon className="size-4 dark:hidden" />
            </button>
            {(["fr", "en"] as const).map((l) => (
              <button key={l} type="button" onClick={() => setPrefs({ locale: l })} className={cn("rounded-md px-2 py-1 uppercase", prefs.locale === l ? "bg-ink/[0.07] text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="grid flex-1 place-items-center py-8">
          <div className="grid w-full max-w-[380px] animate-in gap-[22px]">
            <img src="/icon.svg" alt="" className="size-[52px] rounded-[14px] shadow-[0_10px_30px_-10px_rgba(255,61,104,.55)]" />
            <div>
              <h1 className="m-0 text-balance font-semibold text-[30px] leading-[1.08] tracking-[-0.04em]">{c.title}</h1>
              <p className="mt-2 max-w-[38ch] text-[15px] text-muted-foreground">{c.lead}</p>
            </div>
            {error && <div className="rounded-xl border border-[var(--color-low)]/30 bg-[var(--color-low)]/10 px-3 py-2.5 text-[14px] text-[var(--color-low)]">{error}</div>}
            <div className="grid gap-3">
              <button
                type="button"
                disabled={!session.configured}
                onClick={() => (window.location.href = "/api/auth/google")}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-input bg-card font-medium text-[13.5px] shadow-[0_1px_2px_rgba(16,17,20,.05)] transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
              >
                <GoogleG />
                {c.google}
              </button>
              {!session.configured && <p className="text-[13px] text-muted-foreground">{c.notConfigured}</p>}
              {session.demoAvailable && (
                <button type="button" onClick={demo} disabled={busy} className="justify-self-center text-[13px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:opacity-50">
                  {c.demo}
                </button>
              )}
            </div>
            <div className="flex items-center justify-center gap-1.5 text-muted-foreground/80 text-xs">
              <Lock className="size-3" />
              {c.trust}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-x-3.5 gap-y-1 text-[12.5px] text-muted-foreground/70">
          {c.foot.map((f, i) => (
            <span key={f} className="flex gap-3.5">
              {i > 0 && <span>·</span>}
              {f}
            </span>
          ))}
          <span className="flex gap-3.5">
            <span>·</span>
            <Link to="/privacy" className="hover:text-foreground">
              {c.privacy}
            </Link>
          </span>
          <span className="flex gap-3.5">
            <span>·</span>
            <Link to="/terms" className="hover:text-foreground">
              {c.terms}
            </Link>
          </span>
        </div>
      </section>

      <aside
        aria-hidden
        className="relative isolate hidden flex-col overflow-hidden rounded-[26px] pt-14 pl-14 text-white lg:flex"
        style={{
          background:
            "radial-gradient(900px 600px at 85% -10%,#ff9a6b 0%,transparent 55%),radial-gradient(700px 520px at 10% 110%,#7b3cff 0%,transparent 60%),radial-gradient(800px 600px at 40% 40%,#ff2e63 0%,transparent 65%),#2a0a1a",
        }}
      >
        <div className="pointer-events-none absolute inset-0 -z-10 opacity-35 mix-blend-overlay" style={{ backgroundImage: grain }} />
        <h2 className="m-0 max-w-[15ch] text-balance font-semibold text-[34px] leading-[1.05] tracking-[-0.04em]">{c.panel}</h2>
        <div className="mt-[18px] flex flex-wrap gap-2">
          {c.chips.map((x) => (
            <span key={x} className="rounded-full border border-white/20 bg-white/15 px-3 py-1.5 text-[13px] backdrop-blur-sm">
              {x}
            </span>
          ))}
        </div>
        <div className="mt-10 grid min-h-0 flex-1 grid-cols-[56px_1fr] overflow-hidden rounded-tl-[18px] bg-[#faf9f5] text-[#1f1e1d] shadow-[0_30px_80px_-20px_rgba(40,0,20,.6)]">
          <nav className="flex flex-col items-center gap-3.5 border-[#ebe9e1] border-r bg-[#f5f4ee] py-4">
            <Sparkles className="size-[22px] text-[#73726c]" strokeWidth={1.75} />
            <span className="grid size-[30px] place-items-center rounded-lg bg-[#e9e7dd]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
            <span className="mt-auto grid size-7 place-items-center rounded-full bg-[#2c2b28] font-semibold text-[#faf9f5] text-xs">A</span>
          </nav>
          <div className="grid min-h-0 min-w-0 grid-rows-[auto_1fr_auto]">
            <div className="flex items-center gap-2 px-5 py-3 text-[#3d3c38] text-[13.5px]">
              <b className="font-[550]">{c.thread}</b>
              <span className="ml-auto rounded-lg border border-[#e3e1d8] bg-white px-2.5 py-1 text-[12.5px]">Share</span>
            </div>
            <div className="mx-auto grid w-full max-w-[640px] content-start gap-[18px] overflow-hidden px-7 pt-2">
              <div className="justify-self-end rounded-[14px] bg-[#f0eee6] px-3.5 py-2.5 text-[14.5px]">{c.you}</div>
              <div className="grid gap-3 font-serif text-[#2b2a27] text-[15.5px] leading-relaxed">
                <div className="flex w-max items-center gap-2.5 rounded-[10px] border border-[#e6e4db] bg-white px-3 py-2 font-sans text-[#3d3c38] text-[13px]">
                  <img src="/icon.svg" alt="" className="size-4 rounded" />
                  Aorta <small className="text-[#8a8880] text-xs">get_health_summary</small>
                </div>
                <div>{c.answer.map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-[#1f1e1d]">{part}</strong> : <span key={i}>{part}</span>))}</div>
                <div className="grid grid-cols-3 gap-2 font-sans">
                  {c.metrics.map(([k, v], i) => (
                    <div key={k} className="flex items-center gap-2.5 rounded-xl border border-[#e6e4db] bg-white p-2.5">
                      <Ring v={[78, 91, 34][i]} c={["#18b26b", "#4f7cff", "#ff8a3d"][i]}>
                        {String([78, 91, 34][i])}
                      </Ring>
                      <div>
                        <small className="block text-[#8a8880] text-[11px]">{k}</small>
                        <span className="font-[550] text-[12.5px]">{v}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="mx-auto mt-2.5 mb-4 grid w-[calc(100%-56px)] max-w-[640px] gap-2.5 rounded-[18px] border border-[#e3e1d8] bg-white px-3.5 pt-3 pb-2.5 shadow-[0_4px_20px_-8px_rgba(0,0,0,.08)]">
              <p className="m-0 text-[#a3a198] text-[14.5px]">{c.reply}</p>
              <div className="flex items-center gap-2 text-[#73726c] text-[12.5px]">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e7df] px-2 py-0.5">
                  <img src="/icon.svg" alt="" className="size-[13px]" />
                  Aorta
                </span>
                <span className="ml-auto">Claude · ChatGPT · Gemini</span>
                <span className="grid size-7 place-items-center rounded-lg bg-[#1f1e1d] text-white">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 19V5M5 12l7-7 7 7" />
                  </svg>
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}
