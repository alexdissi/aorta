import type { NightInsight } from "#/features/insights/schemas/insights.schema";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { sleepDuration } from "#/utils/format";

const START = 20 * 60;
const SPAN = 18 * 60;
const TICKS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18];
const ROWS = 14;

function offset(clock: string): number {
	const [h, min] = clock.split(":").map(Number);
	return (h * 60 + min - START + 1440) % 1440;
}

const pct = (minutes: number) => `${(minutes / SPAN) * 100}%`;

export function ScheduleChart({
	nights,
	usualBed,
	usualWake,
}: {
	nights: NightInsight[];
	usualBed: string | null;
	usualWake: string | null;
}) {
	const rows = nights.slice(-ROWS).reverse();
	const day = new Intl.DateTimeFormat(getLocale(), {
		weekday: "short",
		day: "numeric",
		timeZone: "UTC",
	});
	const guides = [
		usualBed ? { at: offset(usualBed), label: m.usual_bedtime({ time: usualBed }) } : null,
		usualWake ? { at: offset(usualWake), label: m.usual_wake({ time: usualWake }) } : null,
	].filter((g) => g != null);

	return (
		<div className="grid grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] gap-x-3">
			<span />
			<span />
			<span className="text-right text-[11px] text-muted-foreground">{m.night_asleep()}</span>
			{rows.map((n) => {
				const bed = n.bed ? offset(n.bed) : null;
				const wake = n.wake ? offset(n.wake) : null;
				const drawn = bed != null && wake != null && wake > bed && wake <= SPAN;
				return (
					<div key={n.date} className="contents">
						<span className="py-1.5 text-muted-foreground text-xs first-letter:uppercase">
							{day.format(new Date(`${n.date}T12:00:00Z`)).replace(".", "")}
						</span>
						<div className="relative h-7 border-foreground/[0.06] border-b">
							{TICKS.map((t) => (
								<span
									key={t}
									className="absolute inset-y-0 w-px bg-foreground/[0.05]"
									style={{ left: pct(t * 60) }}
								/>
							))}
							{guides.map((g) => (
								<span
									key={g.label}
									className="absolute inset-y-0 border-sleep/50 border-l border-dashed"
									style={{ left: pct(g.at) }}
								/>
							))}
							{drawn ? (
								<div
									className={`group absolute top-1/2 flex h-4 -translate-y-1/2 items-center rounded-full ${n.partial ? "bg-foreground/20" : "bg-sleep/80"}`}
									style={{ left: pct(bed), width: pct(wake - bed) }}
									title={
										n.asleep != null
											? `${n.bed} → ${n.wake} · ${sleepDuration(n.asleep)}`
											: undefined
									}
								>
									<span className="absolute right-full mr-1.5 hidden whitespace-nowrap text-[11px] text-muted-foreground tabular-nums sm:block">
										{n.bed}
									</span>
									<span className="absolute left-full ml-1.5 hidden whitespace-nowrap text-[11px] text-muted-foreground tabular-nums sm:block">
										{n.wake}
									</span>
								</div>
							) : (
								<span className="absolute inset-0 flex items-center pl-2 text-muted-foreground/60 text-xs">
									{m.no_night_recorded()}
								</span>
							)}
						</div>
						<span className="py-1.5 text-right text-xs tabular-nums">
							{n.asleep == null ? "" : n.partial ? m.partial_short() : sleepDuration(n.asleep)}
						</span>
					</div>
				);
			})}
			<span />
			<div className="relative mt-1.5 h-4 text-[11px] text-muted-foreground tabular-nums">
				{TICKS.map((t) => (
					<span
						key={t}
						className={`absolute -translate-x-1/2 ${t % 4 === 0 ? "" : "max-sm:hidden"}`}
						style={{ left: pct(t * 60) }}
					>
						{String((20 + t) % 24).padStart(2, "0")}h
					</span>
				))}
			</div>
			<span />
			<span />
			<div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground text-xs">
				{guides.map((g) => (
					<span key={g.label} className="flex items-center gap-1.5">
						<span className="h-3 border-sleep border-l border-dashed" />
						{g.label}
					</span>
				))}
			</div>
			<span />
		</div>
	);
}
