import { useEffect, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from "react"

const listeners = new Set<() => void>()
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  window.addEventListener("popstate", cb)
  return () => {
    listeners.delete(cb)
    window.removeEventListener("popstate", cb)
  }
}
export const BASE = window.location.pathname === "/app" || window.location.pathname.startsWith("/app/") ? "/app" : ""
const strip = (p: string) => (BASE && p.startsWith(BASE) ? p.slice(BASE.length) || "/" : p)
const withBase = (to: string) => (to.startsWith("/") ? BASE + (to === "/" && BASE ? "/" : to) : to)
const snapshot = () => strip(window.location.pathname) + window.location.search + window.location.hash

export function navigate(to: string, replace = false) {
  if (to === snapshot()) {
    const h = to.split("#")[1]
    if (h) document.getElementById(h)?.scrollIntoView({ behavior: "smooth", block: "start" })
    return
  }
  if (replace) window.history.replaceState(null, "", withBase(to))
  else window.history.pushState(null, "", withBase(to))
  listeners.forEach((l) => l())
  const hash = to.split("#")[1]
  if (hash) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" }))
}

export function useLocation() {
  const href = useSyncExternalStore(subscribe, snapshot)
  const url = new URL(href, window.location.origin)
  return { path: url.pathname, params: url.searchParams, hash: url.hash.slice(1) }
}

export function useScrollTopOn(key: string) {
  useEffect(() => {
    const hash = window.location.hash.slice(1)
    if (hash) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: "start" }))
    else window.scrollTo({ top: 0 })
  }, [key])
}

export function Link({ to, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return (
    <a
      href={withBase(to)}
      {...props}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e)
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        navigate(to)
      }}
    />
  )
}

export function withParam(path: string, params: URLSearchParams, key: string, value: string | null) {
  const next = new URLSearchParams(params)
  if (value == null) next.delete(key)
  else next.set(key, value)
  const qs = next.toString()
  return qs ? `${path}?${qs}` : path
}
