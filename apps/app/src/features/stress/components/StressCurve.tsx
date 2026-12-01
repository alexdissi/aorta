import { RiMoonLine, RiRunLine } from "@remixicon/react";
import { useId, useState } from "react";
import { ChartTip, TipRow, TipTitle } from "#/components/charts/ChartTip";
import { m } from "#/paraglide/messages.js";
import { bandOfStress, STRESS_COLOR, type StressDay } from "../schemas/stress.schema";

const W = 960;
const BINS_PER_HOUR = 4;

const clock = (bin: number) => {
	const minutes = bin * 15;
	return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

type Span = { from: number; to: number };

function spans(states: string[], state: string): Span[] {
	const out: Span[] = [];
	states.forEach((s, i) => {
		if (s !== state) return;
		const last = out[out.length - 1];
		if (last && last.to === i) last.to = i + 1;
		else out.push({ from: i, to: i + 1 });
	});
	return out;
}

export function StressCurve({
	day,
	height = 220,
	compact = false,
}: {
	day: StressDay;
	height?: number;
	compact?: boolean;
}) {
	const gradient = useId();
	const hatch = useId();
	const [hover, setHover] = useState<number | null>(null);
	const bins = day.bins;
	const lastData = bins.findLastIndex((b) => b.state !== "none");
	if (lastData < 0) return null;
	const end = Math.min(
		bins.length,
		Math.ceil((lastData + 3) / (3 * BINS_PER_HOUR)) * 3 * BINS_PER_HOUR,
	);
	const x = (bin: number) => (bin / end) * W;
	const y = (score: number) => height - (score / 100) * height;
	const states = bins.slice(0, end).map((b) => b.state);

	const lines: string[] = [];
	const areas: string[] = [];
	let run: [number, number][] = [];
	const flush = () => {
		if (run.length > 0) {
			const pts =
				run.length === 1
					? [
							[run[0][0] - 3, run[0][1]],
							[run[0][0] + 3, run[0][1]],
						]
					: run;
			lines.push(`M${pts.map((p) => p.join(",")).join("L")}`);
			areas.push(
				`M${pts[0][0]},${height}L${pts.map((p) => p.join(",")).join("L")}L${pts[pts.length - 1][0]},${height}Z`,
			);
		}
		run = [];
	};
	for (let i = 0; i < end; i++) {
		const b = bins[i];
		if (b.score != null && b.state !== "active") run.push([x(i + 0.5), y(b.score)]);
		else flush();
	}
	flush();

	const hours = Array.from(
		{ length: end / BINS_PER_HOUR / 3 + 1 },
		(_, k) => k * 3 * BINS_PER_HOUR,
	);
	const hovered = hover != null ? bins[hover] : null;

	return (
		<div>
			<div
				className="relative touch-none select-none"
				style={{ height }}
				onPointerMove={(e) => {
					const r = e.currentTarget.getBoundingClientRect();
					const bin = Math.floor(((e.clientX - r.left) / r.width) * end);
					setHover(Math.max(0, Math.min(end - 1, bin)));
				}}
				onPointerLeave={() => setHover(null)}
			>
				<svg
					viewBox={`0 0 ${W} ${height}`}
					preserveAspectRatio="none"
					className="absolute inset-0 size-full overflow-visible"
					aria-hidden="true"
				>
					<defs>
						<linearGradient
							id={gradient}
							gradientUnits="userSpaceOnUse"
							x1="0"
							y1={height}
							x2="0"
							y2="0"
						>
							<stop offset="0" stopColor={STRESS_COLOR.low} />
							<stop offset="0.3" stopColor={STRESS_COLOR.low} />
							<stop offset="0.42" stopColor={STRESS_COLOR.medium} />
							<stop offset="0.6" stopColor={STRESS_COLOR.medium} />
							<stop offset="0.74" stopColor={STRESS_COLOR.high} />
							<stop offset="1" stopColor={STRESS_COLOR.high} />
						</linearGradient>
						<pattern
							id={hatch}
							width="6"
							height="6"
							patternUnits="userSpaceOnUse"
							patternTransform="rotate(45)"
						>
							<line
								x1="0"
								y1="0"
								x2="0"
								y2="6"
								stroke="currentColor"
								strokeWidth="1.5"
								className="text-foreground/15"
							/>
						</pattern>
					</defs>
					{spans(states, "sleep").map((s) => (
						<rect
							key={`s${s.from}`}
							x={x(s.from)}
							y="0"
							width={x(s.to) - x(s.from)}
							height={height}
							className="fill-foreground/[0.04]"
						/>
					))}
					{spans(states, "active").map((s) => (
						<rect
							key={`a${s.from}`}
							x={x(s.from)}
							y="0"
							width={x(s.to) - x(s.from)}
							height={height}
							fill={`url(#${hatch})`}
						/>
					))}
					{[33, 66].map((v) => (
						<line
							key={v}
							x1="0"
							x2={W}
							y1={y(v)}
							y2={y(v)}
							vectorEffect="non-scaling-stroke"
							strokeDasharray="3 4"
							className="stroke-foreground/10"
						/>
					))}
					<line
						x1="0"
						x2={W}
						y1={height}
						y2={height}
						vectorEffect="non-scaling-stroke"
						className="stroke-foreground/10"
					/>
					{areas.map((d) => (
						<path key={d} d={d} fill={`url(#${gradient})`} opacity="0.14" />
					))}
					{lines.map((d) => (
						<path
							key={d}
							d={d}
							fill="none"
							stroke={`url(#${gradient})`}
							strokeWidth="2"
							strokeLinejoin="round"
							strokeLinecap="round"
							vectorEffect="non-scaling-stroke"
						/>
					))}
					{hover != null && (
						<line
							x1={x(hover + 0.5)}
							x2={x(hover + 0.5)}
							y1="0"
							y2={height}
							vectorEffect="non-scaling-stroke"
							className="stroke-foreground/25"
						/>
					)}
				</svg>
				{!compact &&
					spans(states, "sleep").map((s) => (
						<RiMoonLine
							key={`ms${s.from}`}
							className="absolute top-2 size-3.5 -translate-x-1/2 text-muted-foreground"
							style={{ left: `${((s.from + s.to) / 2 / end) * 100}%` }}
						/>
					))}
				{!compact &&
					spans(states, "active")
						.filter((s) => s.to - s.from >= 2)
						.map((s) => (
							<RiRunLine
								key={`mr${s.from}`}
								className="absolute top-2 size-3.5 -translate-x-1/2 text-muted-foreground"
								style={{ left: `${((s.from + s.to) / 2 / end) * 100}%` }}
							/>
						))}
				{!compact && (
					<div className="pointer-events-none absolute inset-y-0 right-0 text-2xs text-muted-foreground">
						<span
							className="absolute right-1 -translate-y-full whitespace-nowrap"
							style={{ top: `${100 - 66}%` }}
						>
							{m.stress_high()}
						</span>
						<span
							className="absolute right-1 -translate-y-full whitespace-nowrap"
							style={{ top: `${100 - 33}%` }}
						>
							{m.stress_medium()}
						</span>
						<span className="absolute right-1 bottom-1 whitespace-nowrap">{m.stress_low()}</span>
					</div>
				)}
				{hover != null && hovered?.score != null && hovered.state !== "active" && (
					<span
						className="pointer-events-none absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-card"
						style={{
							left: `${((hover + 0.5) / end) * 100}%`,
							bottom: `${hovered.score}%`,
							background: STRESS_COLOR[bandOfStress(hovered.score)],
						}}
					/>
				)}
				{hover != null && hovered && (
					<ChartTip left={((hover + 0.5) / end) * 100} top={8}>
						<TipTitle>
							{clock(hover)} – {clock(hover + 1)}
						</TipTitle>
						{hovered.state === "active" ? (
							<p className="text-muted-foreground">{m.stress_active_bin()}</p>
						) : hovered.score != null ? (
							<>
								<TipRow
									label={m.stress_title()}
									value={hovered.score}
									color={STRESS_COLOR[bandOfStress(hovered.score)]}
								/>
								{hovered.state === "sleep" && (
									<p className="text-muted-foreground">{m.stress_asleep()}</p>
								)}
							</>
						) : (
							<p className="text-muted-foreground">{m.stress_no_signal()}</p>
						)}
					</ChartTip>
				)}
			</div>
			<div className="relative mt-2 h-4 text-2xs text-muted-foreground tabular-nums">
				{hours.map((h, k) => (
					<span
						key={h}
						className={`absolute whitespace-nowrap ${k === 0 ? "" : k === hours.length - 1 ? "-translate-x-full" : "-translate-x-1/2"} ${k % 2 === 1 && hours.length > 5 ? "max-sm:hidden" : ""}`}
						style={{ left: `${(h / end) * 100}%` }}
					>
						{clock(h)}
					</span>
				))}
			</div>
		</div>
	);
}
