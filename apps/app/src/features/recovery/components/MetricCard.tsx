import { RiArrowDownLine, RiArrowUpLine } from "@remixicon/react";
import { fullDay } from "#/components/charts/axis";
import { TipRow, TipTitle } from "#/components/charts/ChartTip";
import { LineChart } from "#/components/charts/LineChart";
import type { MetricInsight } from "#/features/insights/schemas/insights.schema";
import { m } from "#/paraglide/messages.js";

const LABELS: Record<MetricInsight["key"], () => string> = {
	hrv: m.driver_hrv,
	resting_hr: m.driver_resting_hr,
	respiratory_rate: m.metric_resp,
	spo2: m.metric_spo2,
	skin_temp: m.metric_temp,
};

function format(metric: MetricInsight, v: number): string {
	if (metric.key === "skin_temp") return `${v > 0 ? "+" : ""}${v.toFixed(1)} °C`;
	if (metric.key === "respiratory_rate" || metric.key === "spo2")
		return `${v.toFixed(1)} ${metric.unit}`;
	return `${Math.round(v)} ${metric.unit}`;
}

function tone(metric: MetricInsight, change: number): string {
	if (Math.abs(change) < 0.5 || metric.better === "stable") return "text-muted-foreground";
	const good = metric.better === "up" ? change > 0 : change < 0;
	return good ? "text-success-foreground" : "text-warning-foreground";
}

export function MetricRow({ metric }: { metric: MetricInsight }) {
	const change =
		metric.last_7 != null && metric.prev_7 != null ? metric.last_7 - metric.prev_7 : null;
	return (
		<div className="grid gap-x-8 gap-y-4 p-5 md:grid-cols-[13rem_minmax(0,1fr)]">
			<div>
				<h3 className="text-muted-foreground text-sm">{LABELS[metric.key]()}</h3>
				<p className="mt-2 font-light text-[28px] tabular-nums leading-none tracking-[-0.03em]">
					{metric.latest != null ? format(metric, metric.latest) : "—"}
				</p>
				<p className="mt-2 text-muted-foreground text-xs tabular-nums">
					{metric.mean != null
						? m.usual_value({ value: format(metric, metric.mean) })
						: m.baseline_pending()}
				</p>
				{change != null &&
				format(metric, Math.abs(change)).replace("+", "") === format(metric, 0).replace("+", "") ? (
					<p className="mt-1 text-muted-foreground text-xs">{m.stable_vs_prev_week()}</p>
				) : (
					change != null && (
						<p className="mt-1 flex items-center gap-1 text-muted-foreground text-xs tabular-nums">
							<span className={`flex items-center gap-0.5 ${tone(metric, change)}`}>
								{change >= 0 ? (
									<RiArrowUpLine className="size-3" />
								) : (
									<RiArrowDownLine className="size-3" />
								)}
								{format(metric, Math.abs(change)).replace("+", "")}
							</span>
							{m.vs_prev_week()}
						</p>
					)
				)}
			</div>
			<LineChart
				points={metric.points}
				lo={metric.lo}
				hi={metric.hi}
				color="var(--foreground)"
				format={(v) => format(metric, v)}
				height={120}
				tip={(point) => (
					<>
						<TipTitle>{fullDay(point.date)}</TipTitle>
						<TipRow
							label={LABELS[metric.key]()}
							value={point.value != null ? format(metric, point.value) : "—"}
						/>
						{metric.mean != null && (
							<TipRow label={m.usual_short()} value={format(metric, metric.mean)} />
						)}
						{metric.lo != null && metric.hi != null && (
							<TipRow
								label={m.usual_range()}
								value={`${format(metric, metric.lo)} – ${format(metric, metric.hi)}`}
							/>
						)}
					</>
				)}
			/>
		</div>
	);
}
