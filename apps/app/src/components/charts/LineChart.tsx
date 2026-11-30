import { type ReactNode, useRef, useState } from "react";
import { shortDate } from "./axis";
import { ChartTip } from "./ChartTip";
import { niceTicks } from "./scale";

export type Point = { date: string; value: number | null };

function bounds(values: number[], lo: number | null, hi: number | null) {
	const all = [...values, ...(lo != null ? [lo] : []), ...(hi != null ? [hi] : [])];
	const min = Math.min(...all);
	const max = Math.max(...all);
	const span = max - min || Math.abs(max) * 0.1 || 1;
	const step = niceTicks(span, { count: 2 })[1] || span / 2;
	const from = Math.floor((min - span * 0.1) / step) * step;
	const to = Math.ceil((max + span * 0.1) / step) * step;
	const ticks: number[] = [];
	for (let v = from; v <= to + step / 1000; v += step) ticks.push(Math.round(v * 100) / 100);
	return { from, to, ticks };
}

export function LineChart({
	points,
	lo,
	hi,
	color,
	format,
	height = 150,
	tip,
	axisLabel = (point) => shortDate(point.date),
	onHover,
	area = false,
}: {
	points: Point[];
	lo: number | null;
	hi: number | null;
	color: string;
	format: (value: number) => string;
	height?: number;
	tip: (point: Point) => ReactNode;
	axisLabel?: (point: Point) => string;
	onHover?: (index: number | null) => void;
	area?: boolean;
}) {
	const box = useRef<HTMLDivElement>(null);
	const [hover, setHover] = useState<number | null>(null);
	const values = points.flatMap((p) => (p.value != null ? [p.value] : []));
	if (values.length === 0)
		return <div style={{ height }} className="rounded-lg bg-foreground/[0.03]" />;
	const { from, to, ticks } = bounds(values, lo, hi);
	const y = (v: number) => 100 - ((v - from) / (to - from)) * 100;
	const x = (i: number) => (points.length === 1 ? 50 : (i / (points.length - 1)) * 100);
	const path = points
		.flatMap((p, i) => (p.value != null ? [`${x(i)},${y(p.value)}`] : []))
		.map((pt, i) => `${i === 0 ? "M" : "L"}${pt}`)
		.join("");
	const lastIndex = points.findLastIndex((p) => p.value != null);
	const marker = hover != null && points[hover].value != null ? hover : lastIndex;
	const markerValue = points[marker]?.value;
	const edgeLabels = [0, Math.floor((points.length - 1) / 2), points.length - 1];

	const onMove = (e: React.PointerEvent) => {
		const rect = box.current?.getBoundingClientRect();
		if (!rect) return;
		const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
		const index = Math.round(ratio * (points.length - 1));
		setHover(index);
		onHover?.(index);
	};
	const onLeave = () => {
		setHover(null);
		onHover?.(null);
	};

	return (
		<div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
			<div
				className="relative text-right text-[11px] text-muted-foreground tabular-nums"
				style={{ height }}
			>
				{ticks.map((t) => (
					<span
						key={t}
						className="absolute right-0 -translate-y-1/2 whitespace-nowrap"
						style={{ top: `${y(t)}%` }}
					>
						{format(t).replace(/[.,]0(?=\D|$)/, "")}
					</span>
				))}
				<span className="invisible block whitespace-nowrap">{format(ticks[ticks.length - 1])}</span>
			</div>
			<div>
				<div
					ref={box}
					className="relative cursor-crosshair"
					style={{ height }}
					onPointerMove={onMove}
					onPointerLeave={onLeave}
				>
					{ticks.map((t) => (
						<div
							key={t}
							className="absolute inset-x-0 border-foreground/[0.07] border-t"
							style={{ top: `${y(t)}%` }}
						/>
					))}
					{lo != null && hi != null && (
						<div
							className="absolute inset-x-0 bg-foreground/[0.07]"
							style={{ top: `${y(hi)}%`, height: `${Math.max(y(lo) - y(hi), 0.5)}%` }}
						/>
					)}
					<svg
						viewBox="0 0 100 100"
						preserveAspectRatio="none"
						className="absolute inset-0 size-full overflow-visible"
						aria-hidden="true"
					>
						{area && (
							<path
								d={`${path}L${x(lastIndex)},100L${x(points.findIndex((p) => p.value != null))},100Z`}
								fill={color}
								fillOpacity="0.12"
								stroke="none"
							/>
						)}
						<path
							d={path}
							fill="none"
							stroke={color}
							strokeWidth="2"
							strokeLinejoin="round"
							strokeLinecap="round"
							vectorEffect="non-scaling-stroke"
						/>
						{hover != null && (
							<line
								x1={x(hover)}
								x2={x(hover)}
								y1="0"
								y2="100"
								stroke="currentColor"
								strokeOpacity=".25"
								vectorEffect="non-scaling-stroke"
							/>
						)}
					</svg>
					{markerValue != null && (
						<span
							className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
							style={{ left: `${x(marker)}%`, top: `${y(markerValue)}%`, background: color }}
						/>
					)}
					{hover != null && (
						<ChartTip
							left={x(hover)}
							top={points[hover].value != null ? y(points[hover].value) : 50}
						>
							{tip(points[hover])}
						</ChartTip>
					)}
				</div>
				<div className="relative mt-2 h-4 text-[11px] text-muted-foreground tabular-nums">
					{edgeLabels.map((i, k) => (
						<span
							key={points[i].date}
							className="absolute whitespace-nowrap"
							style={{
								left: `${x(i)}%`,
								transform: k === 0 ? "none" : k === 2 ? "translateX(-100%)" : "translateX(-50%)",
							}}
						>
							{axisLabel(points[i])}
						</span>
					))}
				</div>
			</div>
		</div>
	);
}
