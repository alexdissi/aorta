import { RiArrowDownLine, RiArrowUpLine, RiHeartPulseLine } from "@remixicon/react";
import { fullDay } from "#/components/charts/axis";
import { BarChart } from "#/components/charts/BarChart";
import { TipRow, TipTitle } from "#/components/charts/ChartTip";
import { Panel } from "#/components/Panel";
import type { Driver, ScoreDay } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { addDays } from "#/utils/dates";
import { BAND_COLOR, bandOf, verdict } from "../bands";
import { TREND_DAYS } from "../ranges";

function Ring({ score }: { score: number }) {
	const r = 52;
	const circumference = 2 * Math.PI * r;
	const color = BAND_COLOR[bandOf(score)];
	return (
		<div className="relative grid size-32 shrink-0 place-items-center">
			<svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden="true">
				<circle
					cx="60"
					cy="60"
					r={r}
					fill="none"
					stroke="currentColor"
					strokeWidth="9"
					className="text-foreground/8"
				/>
				<circle
					cx="60"
					cy="60"
					r={r}
					fill="none"
					stroke={color}
					strokeWidth="9"
					strokeLinecap="round"
					strokeDasharray={circumference}
					strokeDashoffset={circumference * (1 - score / 100)}
				/>
			</svg>
			<span className="font-light text-[40px] tabular-nums leading-none tracking-[-0.04em]">
				{score}
			</span>
		</div>
	);
}

function DriverRow({
	label,
	driver,
	unit,
	higherIsBetter,
}: {
	label: string;
	driver: Driver;
	unit: string;
	higherIsBetter: boolean;
}) {
	const { value, baseline } = driver;
	const delta =
		value != null && baseline != null && baseline > 0
			? ((value - baseline) / baseline) * 100
			: null;
	const good = delta != null && (higherIsBetter ? delta >= 0 : delta <= 0);
	return (
		<div className="flex items-center justify-between gap-3 py-2.5 text-sm">
			<span className="text-muted-foreground">{label}</span>
			<span className="flex items-baseline gap-2 tabular-nums">
				<span className="font-medium">{value != null ? `${Math.round(value)} ${unit}` : "—"}</span>
				{delta != null ? (
					<span
						className={`flex items-center text-xs ${good ? "text-success-foreground" : "text-warning-foreground"}`}
					>
						{delta >= 0 ? (
							<RiArrowUpLine className="size-3" />
						) : (
							<RiArrowDownLine className="size-3" />
						)}
						{Math.abs(Math.round(delta))} %
					</span>
				) : (
					<span className="text-muted-foreground text-xs">{m.baseline_pending()}</span>
				)}
			</span>
		</div>
	);
}

function Trend({ scores, today }: { scores: ScoreDay[]; today: string }) {
	const byDate = new Map(scores.map((s) => [s.date, s]));
	const days = Array.from({ length: TREND_DAYS }, (_, i) => addDays(today, i - (TREND_DAYS - 1)));
	const bars = days.map((date) => {
		const score = byDate.get(date);
		const recovery = score?.recovery;
		return {
			date,
			segments:
				recovery != null
					? [{ key: "recovery", value: recovery, color: BAND_COLOR[bandOf(recovery)] }]
					: [],
			tip: (
				<>
					<TipTitle>{fullDay(date)}</TipTitle>
					{recovery != null ? (
						<TipRow
							label={m.metric_recovery()}
							value={recovery}
							color={BAND_COLOR[bandOf(recovery)]}
						/>
					) : (
						<p className="text-muted-foreground">{m.waiting_data()}</p>
					)}
					{score?.sleep != null && <TipRow label={m.driver_sleep()} value={score.sleep} />}
					{score?.effort != null && <TipRow label={m.metric_effort()} value={score.effort} />}
					{score?.hrv.value != null && (
						<TipRow label={m.driver_hrv()} value={`${Math.round(score.hrv.value)} ms`} />
					)}
					{score?.resting_hr.value != null && (
						<TipRow
							label={m.driver_resting_hr()}
							value={`${Math.round(score.resting_hr.value)} bpm`}
						/>
					)}
				</>
			),
		};
	});
	return <BarChart bars={bars} ticks={[0, 34, 67, 100]} format={String} height={110} />;
}

export function RecoveryPanel({ scores, today }: { scores: ScoreDay[]; today: string }) {
	const current = scores.find((s) => s.date === today) ?? scores.at(-1);
	const score = current?.recovery ?? null;
	const v = score != null ? verdict(bandOf(score)) : null;
	return (
		<Panel icon={RiHeartPulseLine} title={m.metric_recovery()} className="lg:col-span-2">
			<div className="grid gap-6 p-5 md:grid-cols-[auto_minmax(0,1fr)]">
				<div className="flex items-center gap-5">
					{score != null ? (
						<Ring score={score} />
					) : (
						<div className="grid size-32 place-items-center text-muted-foreground">—</div>
					)}
					<div className="md:hidden">
						<p className="font-semibold text-lg tracking-tight">{v?.title ?? m.waiting_data()}</p>
						<p className="mt-1 text-muted-foreground text-sm">
							{v?.advice ?? m.recovery_needs_data()}
						</p>
					</div>
				</div>
				<div className="min-w-0">
					<div className="hidden md:block">
						<p className="font-semibold text-lg tracking-tight">{v?.title ?? m.waiting_data()}</p>
						<p className="mt-1 text-muted-foreground text-sm">
							{v?.advice ?? m.recovery_needs_data()}
						</p>
					</div>
					<div className="mt-3 divide-y border-t">
						<DriverRow
							label={m.driver_hrv()}
							driver={current?.hrv ?? { value: null, baseline: null }}
							unit="ms"
							higherIsBetter
						/>
						<DriverRow
							label={m.driver_resting_hr()}
							driver={current?.resting_hr ?? { value: null, baseline: null }}
							unit="bpm"
							higherIsBetter={false}
						/>
						<div className="flex items-center justify-between py-2.5 text-sm">
							<span className="text-muted-foreground">{m.driver_sleep()}</span>
							<span className="font-medium tabular-nums">
								{current?.sleep != null ? `${current.sleep} / 100` : "—"}
							</span>
						</div>
					</div>
				</div>
				<div className="md:col-span-2">
					<p className="mb-3 text-muted-foreground text-xs">{m.trend_14_days()}</p>
					<Trend scores={scores} today={today} />
				</div>
			</div>
		</Panel>
	);
}
