import { enGB, fr } from "date-fns/locale"
import { CalendarDays } from "lucide-react"
import { useState } from "react"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover"
import { useI18n } from "@/i18n"
import { cn } from "@/lib/utils"

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

export function DateField({ value, onChange, placeholder, className }: { value: string | null; onChange: (v: string) => void; placeholder: string; className?: string }) {
  const { prefs, f } = useI18n()
  const [open, setOpen] = useState(false)
  const selected = value ? f.parseDay(value) : undefined
  const today = new Date()
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={cn(
          "inline-flex h-10 min-w-48 items-center gap-2.5 rounded-lg border border-input bg-card px-3 text-left text-[15px] shadow-[0_1px_2px_rgba(16,17,20,.05)] outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        <CalendarDays className="size-4 text-muted-foreground" strokeWidth={1.75} />
        <span className={cn("num", !value && "text-muted-foreground")}>{selected ? new Intl.DateTimeFormat(prefs.locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(selected) : placeholder}</span>
      </PopoverTrigger>
      <PopoverPopup align="start" className="w-auto p-2">
        <Calendar
          mode="single"
          locale={prefs.locale === "fr" ? fr : enGB}
          captionLayout="dropdown"
          startMonth={new Date(1920, 0)}
          endMonth={today}
          defaultMonth={selected ?? new Date(1990, 0)}
          disabled={{ after: today }}
          selected={selected}
          onSelect={(d) => {
            if (!d) return
            onChange(ymd(d))
            setOpen(false)
          }}
        />
      </PopoverPopup>
    </Popover>
  )
}
