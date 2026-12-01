import { RiBookOpenLine, RiLineChartLine, RiPulseLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { fullDay } from "#/components/charts/axis";
import { BarChart } from "#/components/charts/BarChart";
import { TipRow, TipTitle } from "#/components/charts/ChartTip";
import { PageLayout } from "#/components/layout/PageLayout";
import { Panel } from "#/components/Panel";
import { m } from "#/paraglide/messages.js";
import { longDuration } from "#/utils/format";
import {
	bandOfStress,
	STRESS_COLOR,
	STRESS_METRICS,
	STRESS_RANGES,
	type StressDay,
	type StressMetric,
	type StressTrend,
} from "../schemas/stress.schema";
import { stressDayQuery, stressTrendQuery } from "../services/stressQueries";
import { bandLabel } from "./bandLabel";
import { StressCurve } from "./StressCurve";

const route = getRouteApi("/_app/stress");

const SOURCES = [
	{
		label: "Firstbeat · Stress and recovery analysis method based on 24-hour HRV",
		href: "https://www.firstbeat.com/wp-content/uploads/2015/10/Stress-and-recovery_white-paper_20145.pdf",
	},
	{
		label: "Tanaka et al. 2001 · Age-predicted maximal heart rate revisited",
		href: "https://pubmed.ncbi.nlm.nih.gov/11153730/",
	},
	{
		label: "Hernandez et al. · Wearable stress detection in sedentary periods",
		href: "https://cpl.uh.edu/wp-content/uploads/joomla-images/publication_files/J60.pdf",
	},
];

const metricLabel = (metric: StressMetric) =>
	metric === "score"
		? m.stress_metric_score()
		: metric === "awake"
			? m.stress_metric_awake()
			: m.stress_metric_sleep();

function Segmented<T extends string>({
	values,
	value,
	label,
	search,
}: {
	values: readonly T[];
	value: T;
	label: (v: T) => string;
	search: (v: T) => object;
}) {
	return (
		<div className="inline-flex rounded-lg border bg-card p-0.5" role="tablist">
			{values.map((v) => (
				<Link
					key={v}
					to="."
					search={(prev) => ({ ...prev, ...search(v) })}
					resetScroll={false}
					role="tab"
					aria-selected={value === v}
					className="rounded-md px-2.5 py-1 text-muted-foreground text-xs tabular-nums hover:text-foreground aria-selected:bg-accent aria-selected:font-medium aria-selected:text-foreground"
				>
					{label(v)}
				</Link>
			))}
		</div>
	);
}

function Figure({ label, value }: { label: string; value: number | null }) {
	return (
		<div>
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="mt-1 flex items-center gap-1.5 font-medium text-lg tabular-nums">
				{value != null && (
					<span
						className="size-1.5 rounded-full"
						style={{ background: STRESS_COLOR[bandOfStress(value)] }}
					/>
				)}
				{value ?? "—"}
			</dd>
		</div>
	);
}

function TodayPanel({ day }: { day: StressDay }) {
	const counted = day.low_minutes + day.medium_minutes + day.high_minutes;
	const share = (minutes: number) => (counted > 0 ? Math.round((minutes / counted) * 100) : 0);
	const bands = [
		{ key: "high", label: m.stress_high(), minutes: day.high_minutes, color: STRESS_COLOR.high },
		{
			key: "medium",
			label: m.stress_medium(),
			minutes: day.medium_minutes,
			color: STRESS_COLOR.medium,
		},
		{ key: "low", label: m.stress_low(), minutes: day.low_minutes, color: STRESS_COLOR.low },
	];
	const dominant = bands.reduce((a, b) => (b.minutes > a.minutes ? b : a));

	return (
		<Panel icon={RiPulseLine} title={m.stress_today_title()}>
			{day.score == null ? (
				<p className="p-5 text-muted-foreground text-sm">{m.stress_not_enough()}</p>
			) : (
				<>
					<div className="grid gap-x-10 gap-y-6 p-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
						<div className="flex flex-col">
							<p className="font-light text-display-xl tabular-nums leading-none tracking-[-0.04em]">
								{day.score}
								<span className="ml-1.5 text-base text-muted-foreground tracking-normal">
									/ 100
								</span>
							</p>
							<p className="mt-3 flex items-center gap-2 font-medium text-sm">
								<span
									className="size-2 rounded-full"
									style={{ background: STRESS_COLOR[bandOfStress(day.score)] }}
								/>
								{m.stress_band_line({ band: bandLabel(day.score).toLowerCase() })}
							</p>
							<p className="mt-1 text-muted-foreground text-sm">
								{m.stress_share_line({
									pct: share(dominant.minutes),
									band: dominant.label.toLowerCase(),
								})}
							</p>
							<dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t pt-5 lg:mt-auto">
								<Figure label={m.stress_metric_awake()} value={day.awake} />
								<Figure label={m.stress_metric_sleep()} value={day.sleep} />
								<Figure label={m.stress_peak()} value={day.peak} />
								<Figure label={m.stress_lowest()} value={day.lowest} />
							</dl>
						</div>
						<StressCurve day={day} height={240} />
					</div>
					<div className="grid gap-x-8 gap-y-4 border-t p-5 sm:grid-cols-3">
						{bands.map((b) => (
							<div key={b.key}>
								<div className="flex items-baseline justify-between text-sm">
									<span className="flex items-center gap-2">
										<span className="size-2 rounded-full" style={{ background: b.color }} />
										{b.label}
									</span>
									<span className="tabular-nums">
										{longDuration(b.minutes)}
										<span className="ml-2 text-muted-foreground text-xs">{share(b.minutes)} %</span>
									</span>
								</div>
								<div className="mt-2 h-1.5 rounded-full bg-foreground/[0.06]">
									<div
										className="h-full rounded-full"
										style={{ width: `${share(b.minutes)}%`, background: b.color }}
									/>
								</div>
							</div>
						))}
						<p className="text-muted-foreground text-xs sm:col-span-3">
							{m.stress_measured_line({
								measured: longDuration(day.measured_minutes),
								active: longDuration(day.active_minutes),
							})}
						</p>
					</div>
				</>
			)}
		</Panel>
	);
}

function datesBack(today: string, count: number): string[] {
	const end = new Date(`${today}T12:00:00Z`);
	return Array.from({ length: count }, (_, k) => {
		const d = new Date(end);
		d.setUTCDate(end.getUTCDate() - (count - 1 - k));
		return d.toISOString().slice(0, 10);
	});
}

function TrendPanel({
	trend,
	today,
	metric,
	days,
}: {
	trend: StressTrend;
	today: string;
	metric: StressMetric;
	days: string;
}) {
	const byDate = new Map(trend.days.map((d) => [d.date, d[metric]]));
	const dates = datesBack(today, Number(days));
	const values = dates.map((d) => byDate.get(d) ?? null);
	const measured = values.filter((v): v is number => v != null);
	const average =
		measured.length > 0 ? Math.round(measured.reduce((a, b) => a + b, 0) / measured.length) : null;
	const normal = trend.normals[metric];
	const top = Math.max(40, Math.ceil(Math.max(...measured, normal?.hi ?? 0) / 20) * 20);
	const ticks = Array.from({ length: top / 20 + 1 }, (_, k) => k * 20);
	const label = metricLabel(metric);

	return (
		<Panel
			icon={RiLineChartLine}
			title={m.stress_trends()}
			action={
				<Segmented
					values={STRESS_RANGES}
					value={days as (typeof STRESS_RANGES)[number]}
					label={(d) => m.range_days({ days: d })}
					search={(d) => ({ days: d })}
				/>
			}
		>
			<div className="flex flex-wrap items-end justify-between gap-4 p-5 pb-2">
				<div>
					<p className="text-muted-foreground text-sm">
						{m.stress_average_over({ metric: label, days })}
					</p>
					<p className="mt-2 font-light text-display-sm tabular-nums leading-none">
						{average ?? "—"}
					</p>
					<p className="mt-2 text-muted-foreground text-xs">
						{normal
							? m.stress_normal_range({ lo: normal.lo, hi: normal.hi })
							: m.stress_normal_none()}
					</p>
				</div>
				<Segmented
					values={STRESS_METRICS}
					value={metric}
					label={metricLabel}
					search={(v) => ({ metric: v })}
				/>
			</div>
			<div className="px-5 pt-3 pb-5">
				<BarChart
					height={180}
					ticks={ticks}
					format={(v) => String(v)}
					references={
						normal
							? [
									{
										value: normal.lo,
										label: m.stress_normal_low({ value: normal.lo }),
										dashed: true,
									},
									{
										value: normal.hi,
										label: m.stress_normal_high({ value: normal.hi }),
										dashed: true,
									},
								]
							: []
					}
					bars={dates.map((date, i) => {
						const v = values[i];
						return {
							date,
							segments:
								v != null
									? [{ key: "v", value: Math.max(v, 1), color: STRESS_COLOR[bandOfStress(v)] }]
									: [],
							tip: (
								<>
									<TipTitle>{fullDay(date)}</TipTitle>
									{v != null ? (
										<TipRow label={label} value={v} color={STRESS_COLOR[bandOfStress(v)]} />
									) : (
										<p className="text-muted-foreground">{m.stress_no_signal()}</p>
									)}
								</>
							),
						};
					})}
				/>
			</div>
		</Panel>
	);
}

function MethodPanel({ day }: { day: StressDay }) {
	const rest = day.resting_hr ?? 0;
	const max = day.max_hr ?? 0;
	const params = [
		{ label: m.stress_param_calm(), value: `${Math.round(rest)} bpm` },
		{ label: m.stress_param_top(), value: `${Math.round(rest + 0.3 * (max - rest))} bpm` },
		{ label: m.stress_param_max(), value: `${Math.round(max)} bpm` },
		{ label: m.stress_param_excluded(), value: longDuration(day.active_minutes) },
	];
	return (
		<Panel icon={RiBookOpenLine} title={m.stress_method_title()}>
			<div className="grid gap-x-10 gap-y-6 p-5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
				<div className="space-y-3 text-sm">
					<p className="text-pretty text-muted-foreground leading-relaxed">
						{m.stress_method_body()}
					</p>
					<ol className="space-y-2 text-muted-foreground">
						{[
							m.stress_method_calm(),
							m.stress_method_scale(),
							m.stress_method_hrv(),
							m.stress_method_activity(),
						].map((step, i) => (
							<li key={step} className="grid grid-cols-[1.25rem_minmax(0,1fr)] leading-relaxed">
								<span className="font-mono text-foreground/60 text-xs leading-relaxed">
									{i + 1}
								</span>
								{step}
							</li>
						))}
					</ol>
				</div>
				{rest > 0 && (
					<div>
						<p className="mb-3 text-muted-foreground text-xs">{m.stress_params()}</p>
						<dl className="divide-y rounded-xl border">
							{params.map((p) => (
								<div
									key={p.label}
									className="flex items-center justify-between px-4 py-2.5 text-sm"
								>
									<dt className="text-muted-foreground">{p.label}</dt>
									<dd className="font-medium tabular-nums">{p.value}</dd>
								</div>
							))}
						</dl>
					</div>
				)}
				<ul className="space-y-1.5 border-t pt-4 md:col-span-2">
					{SOURCES.map((s) => (
						<li key={s.href}>
							<a
								href={s.href}
								target="_blank"
								rel="noopener noreferrer"
								className="text-muted-foreground text-xs underline decoration-dotted underline-offset-2 hover:text-foreground"
							>
								{s.label}
							</a>
						</li>
					))}
				</ul>
			</div>
		</Panel>
	);
}

export function StressContent() {
	const { days = "14", metric = "score" } = route.useSearch();
	const { data: today } = useSuspenseQuery(stressDayQuery());
	const { data: trend } = useSuspenseQuery(stressTrendQuery(days));
	return (
		<PageLayout title={m.stress_title()} description={m.stress_desc()}>
			<div className="space-y-4">
				<TodayPanel day={today} />
				<TrendPanel trend={trend} today={today.date} metric={metric} days={days} />
				<MethodPanel day={today} />
			</div>
		</PageLayout>
	);
}
