import { RiLineChartLine } from "@remixicon/react";
import { useRef } from "react";
import { Panel } from "#/components/Panel";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import type { Samples } from "../schemas/workout.schema";
import { clampToPercentiles, clockDuration, paceLabel, paceSeries, smooth } from "../utils/route";

type Track = {
	key: string;
	label: string;
	values: (number | null)[];
	format: (v: number) => string;
	color: string;
	invert?: boolean;
	fill?: boolean;
	summary: string;
};

function scale(values: number[], invert: boolean) {
	const lo = Math.min(...values);
	const hi = Math.max(...values);
	const pad = Math.max((hi - lo) * 0.12, 1);
	const from = lo - pad;
	const to = hi + pad;
	return (v: number) => {
		const r = (v - from) / (to - from);
		return invert ? r * 100 : 100 - r * 100;
	};
}

function Row({ track, x, hover }: { track: Track; x: number[]; hover: number | null }) {
	const known = track.values.filter((v): v is number => v != null);
	const y = scale(known, track.invert ?? false);
	const segments: string[] = [];
	let open = false;
	track.values.forEach((v, i) => {
		if (v == null) {
			open = false;
			return;
		}
		segments.push(`${open ? "L" : "M"}${x[i]},${y(v)}`);
		open = true;
	});
	const path = segments.join("");
	const first = track.values.findIndex((v) => v != null);
	const last = track.values.findLastIndex((v) => v != null);
	const current = hover != null ? track.values[hover] : null;
	return (
		<div className="grid grid-cols-[6.5rem_minmax(0,1fr)] sm:grid-cols-[9.5rem_minmax(0,1fr)] items-stretch border-t first:border-t-0">
			<div className="py-3 pr-4">
				<p className="text-muted-foreground text-xs">{track.label}</p>
				<p className="mt-1 whitespace-nowrap font-medium text-[13px] tabular-nums sm:text-[15px]">
					{current != null ? track.format(current) : track.summary}
				</p>
			</div>
			<div className="relative h-24">
				<svg
					viewBox="0 0 100 100"
					preserveAspectRatio="none"
					className="absolute inset-0 size-full"
					aria-hidden="true"
				>
					{track.fill && first >= 0 && (
						<path
							d={`${path}L${x[last]},100L${x[first]},100Z`}
							fill={track.color}
							fillOpacity="0.14"
						/>
					)}
					<path
						d={path}
						fill="none"
						stroke={track.color}
						strokeWidth="1.6"
						strokeLinejoin="round"
						vectorEffect="non-scaling-stroke"
					/>
				</svg>
				{hover != null && current != null && (
					<span
						className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
						style={{ left: `${x[hover]}%`, top: `${y(current)}%`, background: track.color }}
					/>
				)}
			</div>
		</div>
	);
}

const mean = (values: (number | null)[]) => {
	const known = values.filter((v): v is number => v != null);
	return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
};

export function AnalysisPanel({
	samples,
	avgPace,
	hover,
	onHover,
}: {
	samples: Samples;
	avgPace: number | null;
	hover: number | null;
	onHover: (index: number | null) => void;
}) {
	const area = useRef<HTMLDivElement>(null);
	const total = samples.d[samples.d.length - 1] || 1;
	const x = samples.d.map((d) => (d / total) * 100);
	const pace = clampToPercentiles(smooth(paceSeries(samples.t, samples.d), 2), 0.03, 0.97);
	const altitude = smooth(samples.alt, 6);
	const hrAvg = mean(samples.hr);
	const alts = samples.alt.filter((v): v is number => v != null);
	const all: Track[] = [
		{
			key: "pace",
			label: m.pace(),
			values: pace,
			format: (v) => `${paceLabel(v)} /km`,
			color: "var(--effort)",
			invert: true,
			summary: avgPace != null ? m.avg_value({ value: `${paceLabel(avgPace)} /km` }) : "—",
		},
		{
			key: "hr",
			label: m.heart_rate(),
			values: samples.hr,
			format: (v) => `${Math.round(v)} bpm`,
			color: "#e5484d",
			summary: hrAvg != null ? m.avg_value({ value: `${Math.round(hrAvg)} bpm` }) : "—",
		},
		{
			key: "alt",
			label: m.altitude(),
			values: altitude,
			format: (v) => `${Math.round(v)} m`,
			color: "var(--muted-foreground)",
			fill: true,
			summary: alts.length
				? `${Math.round(Math.min(...alts))} – ${Math.round(Math.max(...alts))} m`
				: "—",
		},
		{
			key: "cad",
			label: m.cadence(),
			values: smooth(samples.cad ?? [], 3),
			format: (v) => `${Math.round(v)} ${m.per_minute_steps()}`,
			color: "#8f9bff",
			summary:
				mean(samples.cad ?? []) != null
					? m.avg_value({
							value: `${Math.round(mean(samples.cad ?? []) ?? 0)} ${m.per_minute_steps()}`,
						})
					: "—",
		},
	];
	const tracks = all.filter((t) => t.values.some((v) => v != null));

	const onMove = (e: React.PointerEvent) => {
		const rect = area.current?.getBoundingClientRect();
		if (!rect) return;
		const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1) * 100;
		let best = 0;
		for (let i = 1; i < x.length; i++)
			if (Math.abs(x[i] - ratio) < Math.abs(x[best] - ratio)) best = i;
		onHover(best);
	};
	const km = (meters: number) =>
		`${(meters / 1000).toLocaleString(getLocale(), { maximumFractionDigits: 1 })} km`;

	return (
		<Panel
			icon={RiLineChartLine}
			title={m.analysis_title()}
			action={
				<span className="hidden text-muted-foreground text-xs tabular-nums sm:inline">
					{hover != null
						? `${km(samples.d[hover])} · ${clockDuration(samples.t[hover])}`
						: m.analysis_hint()}
				</span>
			}
		>
			<div
				className="relative px-5 py-2"
				onPointerMove={onMove}
				onPointerLeave={() => onHover(null)}
			>
				{tracks.map((t) => (
					<Row key={t.key} track={t} x={x} hover={hover} />
				))}
				<div
					ref={area}
					className="pointer-events-none absolute inset-y-2 right-5 left-[calc(6.5rem+1.25rem)] sm:left-[calc(9.5rem+1.25rem)]"
				>
					{hover != null && (
						<div
							className="absolute inset-y-0 w-px bg-foreground/30"
							style={{ left: `${x[hover]}%` }}
						/>
					)}
				</div>
				<div className="ml-[6.5rem] flex sm:ml-[9.5rem] justify-between border-t pt-2 pb-1 text-[11px] text-muted-foreground tabular-nums">
					<span>0 km</span>
					<span>{km(total / 2)}</span>
					<span>{km(total)}</span>
				</div>
			</div>
		</Panel>
	);
}
