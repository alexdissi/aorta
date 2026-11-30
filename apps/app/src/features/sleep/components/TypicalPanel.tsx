import { RiRulerLine } from "@remixicon/react";
import { useState } from "react";
import { ChartTip, TipRow, TipTitle } from "#/components/charts/ChartTip";
import { Panel } from "#/components/Panel";
import type { NightInsight, SleepInsights } from "#/features/insights/schemas/insights.schema";
import { m } from "#/paraglide/messages.js";
import { sleepDuration } from "#/utils/format";

type Row = {
	label: string;
	value: number | null;
	band: [number, number] | null;
	format: (v: number) => string;
};

function RangeRow({ label, value, band, format }: Row) {
	const [open, setOpen] = useState(false);
	const max = Math.max(value ?? 0, band?.[1] ?? 0) * 1.25 || 1;
	const inside = value != null && band != null && value >= band[0] && value <= band[1];
	return (
		<div
			className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 text-sm"
			onPointerEnter={() => setOpen(true)}
			onPointerLeave={() => setOpen(false)}
		>
			<span className="text-muted-foreground">{label}</span>
			<div className="relative h-2 rounded-full bg-foreground/[0.06]">
				{band && (
					<span
						className="absolute inset-y-0 rounded-full bg-sleep/25"
						style={{
							left: `${(band[0] / max) * 100}%`,
							width: `${((band[1] - band[0]) / max) * 100}%`,
						}}
					/>
				)}
				{open && (
					<ChartTip left={value != null ? (value / max) * 100 : 50} top={0}>
						<TipTitle>{label}</TipTitle>
						<TipRow label={m.last_night()} value={value != null ? format(value) : "—"} />
						<TipRow
							label={m.usual_range()}
							value={band ? `${format(band[0])} – ${format(band[1])}` : m.baseline_pending()}
						/>
					</ChartTip>
				)}
				{value != null && (
					<span
						className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
						style={{
							left: `${(value / max) * 100}%`,
							background: inside ? "var(--sleep)" : "var(--effort)",
						}}
					/>
				)}
			</div>
			<span className="w-16 text-right font-medium tabular-nums">
				{value != null ? format(value) : "—"}
			</span>
		</div>
	);
}

export function TypicalPanel({
	data,
	night,
}: {
	data: SleepInsights;
	night: NightInsight | undefined;
}) {
	const t = data.typical;
	const rows: Row[] = [
		{
			label: m.night_asleep(),
			value: night?.asleep ?? null,
			band: t.asleep,
			format: sleepDuration,
		},
		{ label: m.stage_deep(), value: night?.deep ?? null, band: t.deep, format: sleepDuration },
		{ label: m.stage_rem(), value: night?.rem ?? null, band: t.rem, format: sleepDuration },
		{ label: m.stage_light(), value: night?.light ?? null, band: t.light, format: sleepDuration },
		{ label: m.stage_awake(), value: night?.awake ?? null, band: t.awake, format: sleepDuration },
		{
			label: m.efficiency(),
			value: night?.efficiency ?? null,
			band: t.efficiency,
			format: (v) => `${Math.round(v)} %`,
		},
	];
	return (
		<Panel icon={RiRulerLine} title={m.typical_title()}>
			<p className="px-4 pt-3 text-muted-foreground text-xs">{m.typical_desc()}</p>
			<div className="divide-y">
				{rows.map((r) => (
					<RangeRow key={r.label} {...r} />
				))}
			</div>
		</Panel>
	);
}
