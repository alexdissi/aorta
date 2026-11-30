import { type ReactNode, useState } from "react";
import { ChartTip } from "./ChartTip";
import { XAxis } from "./XAxis";

export type Segment = { key: string; value: number; color: string };
export type Bar = { date: string; segments: Segment[]; tip: ReactNode };
export type Reference = { value: number; label: string; dashed?: boolean };
export type LegendItem = { key: string; label: string; color: string };

export function BarChart({
	bars,
	ticks,
	format,
	references = [],
	legend = [],
	height = 220,
}: {
	bars: Bar[];
	ticks: number[];
	format: (value: number) => string;
	references?: Reference[];
	legend?: LegendItem[];
	height?: number;
}) {
	const [hover, setHover] = useState<number | null>(null);
	const totals = bars.map((b) => b.segments.reduce((sum, s) => sum + s.value, 0));
	const top = ticks[ticks.length - 1] || 1;
	const pct = (v: number) => (Math.min(v, top) / top) * 100;
	const gap = bars.length > 40 ? "gap-px" : bars.length > 20 ? "gap-0.5" : "gap-1.5";
	return (
		<div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
			<div
				className="relative text-right text-[11px] text-muted-foreground tabular-nums"
				style={{ height }}
			>
				{ticks.map((t) => (
					<span
						key={t}
						className="absolute right-0 translate-y-1/2 whitespace-nowrap"
						style={{ bottom: `${pct(t)}%` }}
					>
						{format(t)}
					</span>
				))}
				<span className="invisible block whitespace-nowrap">{format(top)}</span>
			</div>
			<div>
				<div className="relative" style={{ height }} onPointerLeave={() => setHover(null)}>
					{ticks.map((t) => (
						<div
							key={t}
							className="absolute inset-x-0 border-foreground/[0.07] border-t"
							style={{ bottom: `${pct(t)}%` }}
						/>
					))}
					<div className={`absolute inset-0 flex items-end ${gap}`}>
						{bars.map((b, i) => (
							<div
								key={b.date}
								className="flex h-full flex-1 flex-col-reverse transition-opacity duration-150"
								style={{ opacity: hover == null || hover === i ? 1 : 0.4 }}
								onPointerEnter={() => setHover(i)}
							>
								{totals[i] === 0 ? (
									<span className="h-[2px] rounded-sm bg-foreground/15" />
								) : (
									b.segments.map((s) => (
										<span
											key={s.key}
											className="first:rounded-b-[3px] last:rounded-t-[3px]"
											style={{ height: `${(s.value / top) * 100}%`, background: s.color }}
										/>
									))
								)}
							</div>
						))}
					</div>
					{references.map((r) => (
						<div
							key={r.label}
							className={`pointer-events-none absolute inset-x-0 h-0 border-t ${r.dashed ? "border-foreground/50 border-dashed" : "border-foreground/70"}`}
							style={{ bottom: `${pct(r.value)}%` }}
						/>
					))}
					{hover != null && (
						<ChartTip
							left={((hover + 0.5) / bars.length) * 100}
							top={100 - Math.max(pct(totals[hover]), 4)}
						>
							{bars[hover].tip}
						</ChartTip>
					)}
				</div>
				<XAxis dates={bars.map((b) => b.date)} gap={gap} />
				{(legend.length > 0 || references.length > 0) && (
					<div className="flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground text-xs">
						{legend.map((l) => (
							<span key={l.key} className="flex items-center gap-1.5">
								<span className="size-2 rounded-full" style={{ background: l.color }} />
								{l.label}
							</span>
						))}
						{references.map((r) => (
							<span key={r.label} className="flex items-center gap-1.5">
								<span
									className={`w-4 border-t ${r.dashed ? "border-foreground/60 border-dashed" : "border-foreground/80"}`}
								/>
								{r.label}
							</span>
						))}
					</div>
				)}
			</div>
		</div>
	);
}
