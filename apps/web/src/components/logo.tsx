import { useId } from "react"

export function Mark({ size = 28 }: { size?: number }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#ff2e63" />
          <stop offset="1" stopColor="#ff9a6b" />
        </linearGradient>
      </defs>
      <path d="M15 54V33a17 17 0 0 1 34 0v8" stroke={`url(#${id})`} strokeWidth="7" strokeLinecap="round" />
      <path d="M24 18l-4-8M32 15V5M40 18l4-8" stroke={`url(#${id})`} strokeWidth="5" strokeLinecap="round" />
      <circle cx="49" cy="51" r="4" fill="#ff9a6b" />
    </svg>
  )
}

export function Wordmark() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid size-9 place-items-center rounded-xl bg-[radial-gradient(circle_at_50%_35%,#1b1418,#0b0b0e)] ring-1 ring-white/8">
        <Mark size={24} />
      </div>
      <div className="leading-none">
        <div className="font-semibold tracking-tight">Aorta</div>
      </div>
    </div>
  )
}
