import { useState } from "react";
import { fullDay } from "#/components/charts/axis";
import { ChartTip, TipRow, TipTitle } from "#/components/charts/ChartTip";
import { XAxis } from "#/components/charts/XAxis";
import type { NightInsight } from "#/features/insights/schemas/insights.schema";
import { m } from "#/paraglide/messages.js";
import { sleepDuration } from "#/utils/format";

const START = 20 * 60;
const SPAN = 16 * 60;
const TICKS = [0, 4, 8, 12, 16].map((h) => ({
	at: (h * 60) / SPAN,
	label: `${String((20 + h) % 24).padStart(2, "0")}:00`,
}));

function offset(clock: string): number {
	const [h, m] = clock.split(":").map(Number);
	return (h * 60 + m - START + 1440) % 1440;
}

export function ScheduleChart({
	nights,
	height = 240,
}: {
	nights: NightInsight[];
	height?: number;
}) {
	const [hover, setHover] = useState<number | null>(null);
	const hovered = hover != null ? nights[hover] : null;
	const gap = nights.length > 20 ? "gap-0.5" : "gap-1.5";
	return (
		<div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
			<div
				className="relative text-right text-[11px] text-muted-foreground tabular-nums"
				style={{ height }}
			>
				{TICKS.map((t) => (
					<span
						key={t.label}
						className="absolute right-0 -translate-y-1/2"
						style={{ top: `${t.at * 100}%` }}
					>
						{t.label}
					</span>
				))}
				<span className="invisible block">00:00</span>
			</div>
			<div>
				<div className="relative" style={{ height }} onPointerLeave={() => setHover(null)}>
					{TICKS.map((t) => (
						<div
							key={t.label}
							className="absolute inset-x-0 border-foreground/[0.07] border-t"
							style={{ top: `${t.at * 100}%` }}
						/>
					))}
					<div className={`absolute inset-0 flex ${gap}`}>
						{nights.map((n, i) => {
							const top = n.bed ? offset(n.bed) : 0;
							const bottom = n.wake ? offset(n.wake) : 0;
							const drawn = n.bed && n.wake && bottom > top && bottom <= SPAN;
							return (
								<span
									key={n.date}
									className="relative flex-1 transition-opacity duration-150"
									style={{ opacity: hover == null || hover === i ? 1 : 0.4 }}
									onPointerEnter={() => setHover(i)}
								>
									{drawn && (
										<span
											className="absolute inset-x-0 rounded-[3px] bg-sleep/70"
											style={{
												top: `${(top / SPAN) * 100}%`,
												height: `${((bottom - top) / SPAN) * 100}%`,
											}}
										/>
									)}
								</span>
							);
						})}
					</div>
					{hover != null && hovered && (
						<ChartTip
							left={((hover + 0.5) / nights.length) * 100}
							top={hovered.bed ? (offset(hovered.bed) / SPAN) * 100 : 50}
						>
							<TipTitle>{fullDay(hovered.date)}</TipTitle>
							{hovered.bed && hovered.wake ? (
								<>
									<TipRow label={m.bedtime()} value={hovered.bed} />
									<TipRow label={m.wake_time()} value={hovered.wake} />
									{hovered.asleep != null && (
										<TipRow label={m.night_asleep()} value={sleepDuration(hovered.asleep)} />
									)}
								</>
							) : (
								<p className="text-muted-foreground">{m.no_night_recorded()}</p>
							)}
						</ChartTip>
					)}
				</div>
				<XAxis dates={nights.map((n) => n.date)} gap={gap} />
			</div>
		</div>
	);
}
