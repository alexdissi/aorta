import { useEffect, useState } from "react"

export type Theme = "system" | "light" | "dark"

const media = () => window.matchMedia("(prefers-color-scheme: dark)")

export function readTheme(): Theme {
  try {
    const v = localStorage.getItem("pulse-theme")
    return v === "light" || v === "dark" ? v : "system"
  } catch {
    return "system"
  }
}

export function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && media().matches)
  document.documentElement.classList.toggle("dark", dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0c0b0d" : "#f7f5f3")
}

const listeners = new Set<(t: Theme) => void>()

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem("pulse-theme", theme)
  } catch {
    applyTheme(theme)
  }
  applyTheme(theme)
  listeners.forEach((l) => l(theme))
}

export function watchSystemTheme() {
  media().addEventListener("change", () => {
    if (readTheme() === "system") applyTheme("system")
  })
}

export function useTheme() {
  const [theme, set] = useState<Theme>(readTheme)
  useEffect(() => {
    listeners.add(set)
    return () => {
      listeners.delete(set)
    }
  }, [])
  return [theme, setTheme] as const
}
