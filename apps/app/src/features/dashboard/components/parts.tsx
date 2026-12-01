import { useState } from "react";
import { fullDay } from "#/components/charts/axis";
import { ChartTip, TipRow, TipTitle } from "#/components/charts/ChartTip";
import type { SleepSession } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { sleepDuration } from "#/utils/format";

export const STAGES = [
	{ kind: "deep", color: "#4f46e5", label: m.stage_deep },
	{ kind: "rem", color: "#8f9bff", label: m.stage_rem },
	{ kind: "light", color: "#c3c9ff", label: m.stage_light },
	{ kind: "awake", color: "#ffb38a", label: m.stage_awake },
] as const;

export function Ring({
	score,
	color,
	size = 96,
	stroke = 8,
}: {
	score: number | null;
	color: string;
	size?: number;
	stroke?: number;
}) {
	const r = 50 - stroke / 2 - 1;
	const c = 2 * Math.PI * r;
	return (
		<div
			className="relative grid shrink-0 place-items-center"
			style={{ width: size, height: size }}
		>
			<svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
				<circle
					cx="50"
					cy="50"
					r={r}
					fill="none"
					strokeWidth={stroke}
					className="stroke-foreground/8"
				/>
				{score != null && (
					<circle
						cx="50"
						cy="50"
						r={r}
						fill="none"
						stroke={color}
						strokeWidth={stroke}
						strokeLinecap="round"
						strokeDasharray={c}
						strokeDashoffset={c * (1 - score / 100)}
					/>
				)}
			</svg>
			<span
				className="font-light tabular-nums leading-none tracking-[-0.04em]"
				style={{ fontSize: size * 0.32 }}
			>
				{score ?? "—"}
			</span>
		</div>
	);
}

export function Big({
	children,
	unit,
	size = 36,
}: {
	children: React.ReactNode;
	unit?: React.ReactNode;
	size?: number;
}) {
	return (
		<p
			className="font-light tabular-nums leading-none tracking-[-0.035em]"
			style={{ fontSize: size }}
		>
			{children}
			{unit && <span className="ml-1 text-muted-foreground text-sm tracking-normal">{unit}</span>}
		</p>
	);
}

export function Stat({
	label,
	value,
	color,
}: {
	label: string;
	value: React.ReactNode;
	color?: string;
}) {
	return (
		<div className="min-w-0">
			<dt className="truncate text-muted-foreground text-xs">{label}</dt>
			<dd className="mt-0.5 flex items-center gap-1.5 font-medium text-sm tabular-nums">
				{color && <span className="size-1.5 rounded-full" style={{ background: color }} />}
				{value}
			</dd>
		</div>
	);
}

export function MiniBars({
	dates,
	values,
	color,
	label,
	format,
	baseline = 0,
}: {
	dates: string[];
	values: (number | null)[];
	color: string;
	label: string;
	format: (v: number) => string;
	baseline?: number;
}) {
	const [hover, setHover] = useState<number | null>(null);
	const known = values.filter((v): v is number => v != null);
	const low = baseline > 0 ? Math.min(...known) * baseline : 0;
	const high = Math.max(...known, 1);
	const last = values.length - 1;
	return (
		<div
			className="relative flex min-h-10 flex-1 items-end gap-1"
			onPointerLeave={() => setHover(null)}
		>
			{values.map((v, i) => (
				<div
					key={dates[i]}
					className="flex h-full flex-1 items-end"
					onPointerEnter={() => setHover(i)}
				>
					<span
						className="w-full rounded-xs transition-opacity"
						style={{
							height:
								v != null ? `${Math.max(((v - low) / Math.max(high - low, 1)) * 100, 6)}%` : "2px",
							background:
								v != null ? color : "color-mix(in srgb, var(--foreground) 12%, transparent)",
							opacity: hover != null ? (hover === i ? 1 : 0.35) : i === last ? 1 : 0.5,
						}}
					/>
				</div>
			))}
			{hover != null && (
				<ChartTip left={((hover + 0.5) / values.length) * 100} top={0}>
					<TipTitle>{fullDay(dates[hover])}</TipTitle>
					{values[hover] != null ? (
						<TipRow label={label} value={format(values[hover] as number)} color={color} />
					) : (
						<p className="text-muted-foreground">{m.waiting_data()}</p>
					)}
				</ChartTip>
			)}
		</div>
	);
}

export function StageBar({
	night,
	clock,
	height = 28,
}: {
	night: SleepSession;
	clock: Intl.DateTimeFormat;
	height?: number;
}) {
	const [hover, setHover] = useState<number | null>(null);
	const start = new Date(night.start).getTime();
	const span = new Date(night.end).getTime() - start;
	const stage = hover != null ? night.stages[hover] : null;
	return (
		<div
			className="relative rounded-lg bg-foreground/5"
			style={{ height }}
			onPointerLeave={() => setHover(null)}
		>
			<div className="absolute inset-0 overflow-hidden rounded-lg">
				{night.stages.map((s, i) => {
					const from = new Date(s.start).getTime();
					const to = new Date(s.end).getTime();
					return (
						<span
							key={s.start}
							className="absolute inset-y-0 transition-opacity"
							style={{
								left: `${((from - start) / span) * 100}%`,
								width: `${((to - from) / span) * 100}%`,
								background: STAGES.find((st) => st.kind === s.kind)?.color,
								opacity: hover == null || hover === i ? 1 : 0.45,
							}}
							onPointerEnter={() => setHover(i)}
						/>
					);
				})}
			</div>
			{stage && (
				<ChartTip
					left={
						(((new Date(stage.start).getTime() + new Date(stage.end).getTime()) / 2 - start) /
							span) *
						100
					}
					top={0}
				>
					<TipTitle>{STAGES.find((st) => st.kind === stage.kind)?.label()}</TipTitle>
					<TipRow
						label={`${clock.format(new Date(stage.start))} → ${clock.format(new Date(stage.end))}`}
						value={sleepDuration(
							Math.round((new Date(stage.end).getTime() - new Date(stage.start).getTime()) / 60000),
						)}
					/>
				</ChartTip>
			)}
		</div>
	);
}

export function StageLegend({ night }: { night: SleepSession }) {
	const minutes: Record<string, number> = {
		deep: night.minutes_deep,
		rem: night.minutes_rem,
		light: night.minutes_light,
		awake: night.minutes_awake,
	};
	return (
		<dl className="grid grid-cols-4 gap-2">
			{STAGES.map((st) => (
				<div key={st.kind} className="min-w-0">
					<dt className="flex items-center gap-1.5 truncate text-muted-foreground text-xs">
						<span className="size-2 shrink-0 rounded-full" style={{ background: st.color }} />
						{st.label()}
					</dt>
					<dd className="mt-0.5 font-medium text-sm tabular-nums">
						{sleepDuration(minutes[st.kind])}
					</dd>
				</div>
			))}
		</dl>
	);
}
