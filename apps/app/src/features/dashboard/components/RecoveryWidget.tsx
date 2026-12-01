import { RiArrowDownLine, RiArrowUpLine, RiHeartPulseLine } from "@remixicon/react";
import { fullDay } from "#/components/charts/axis";
import { BarChart } from "#/components/charts/BarChart";
import { TipRow, TipTitle } from "#/components/charts/ChartTip";
import { Panel } from "#/components/Panel";
import type { Driver, ScoreDay } from "#/features/health/schemas/health.schema";
import { BAND_COLOR, bandOf, verdict } from "#/features/today/bands";
import { m } from "#/paraglide/messages.js";
import { trailing } from "../dates";
import type { WidgetSize } from "../size";
import { Ring } from "./parts";

function delta(d: Driver | undefined) {
	return d?.value != null && d.baseline ? ((d.value - d.baseline) / d.baseline) * 100 : null;
}

function DriverRow({
	label,
	driver,
	unit,
	higherIsBetter,
}: {
	label: string;
	driver: Driver | undefined;
	unit: string;
	higherIsBetter: boolean;
}) {
	const change = delta(driver);
	const good = change != null && (higherIsBetter ? change >= 0 : change <= 0);
	return (
		<div className="flex items-center justify-between gap-3 py-2 text-sm">
			<span className="text-muted-foreground">{label}</span>
			<span className="flex items-baseline gap-2 tabular-nums">
				<span className="font-medium">
					{driver?.value != null ? `${Math.round(driver.value)} ${unit}` : "—"}
				</span>
				{change != null && (
					<span
						className={`flex items-center text-xs ${good ? "text-success-foreground" : "text-warning-foreground"}`}
					>
						{change >= 0 ? (
							<RiArrowUpLine className="size-3" />
						) : (
							<RiArrowDownLine className="size-3" />
						)}
						{Math.abs(Math.round(change))} %
					</span>
				)}
			</span>
		</div>
	);
}

function Drivers({ current }: { current: ScoreDay | undefined }) {
	return (
		<div className="divide-y">
			<DriverRow label={m.driver_hrv()} driver={current?.hrv} unit="ms" higherIsBetter />
			<DriverRow
				label={m.driver_resting_hr()}
				driver={current?.resting_hr}
				unit="bpm"
				higherIsBetter={false}
			/>
			<div className="flex items-center justify-between py-2 text-sm">
				<span className="text-muted-foreground">{m.driver_sleep()}</span>
				<span className="font-medium tabular-nums">
					{current?.sleep != null ? `${current.sleep} / 100` : "—"}
				</span>
			</div>
		</div>
	);
}

function Trend({ scores, today, height }: { scores: ScoreDay[]; today: string; height: number }) {
	const byDate = new Map(scores.map((s) => [s.date, s]));
	return (
		<BarChart
			ticks={[0, 34, 67, 100]}
			format={String}
			height={height}
			bars={trailing(today, 14).map((date) => {
				const r = byDate.get(date)?.recovery;
				return {
					date,
					segments: r != null ? [{ key: "r", value: r, color: BAND_COLOR[bandOf(r)] }] : [],
					tip: (
						<>
							<TipTitle>{fullDay(date)}</TipTitle>
							{r != null ? (
								<TipRow label={m.metric_recovery()} value={r} color={BAND_COLOR[bandOf(r)]} />
							) : (
								<p className="text-muted-foreground">{m.waiting_data()}</p>
							)}
						</>
					),
				};
			})}
		/>
	);
}

export function RecoveryWidget({
	scores,
	today,
	size,
}: {
	scores: ScoreDay[];
	today: string;
	size: WidgetSize;
}) {
	const current = scores.find((s) => s.date === today) ?? scores.at(-1);
	const score = current?.recovery ?? null;
	const color = score != null ? BAND_COLOR[bandOf(score)] : "";
	const v = score != null ? verdict(bandOf(score)) : null;
	const head = (ring: number) => (
		<div className="flex items-center gap-4">
			<Ring score={score} color={color} size={ring} />
			<div className="min-w-0">
				<p className="font-semibold tracking-tight">{v?.title ?? m.waiting_data()}</p>
				<p className="mt-1 line-clamp-3 text-muted-foreground text-sm">
					{v?.advice ?? m.recovery_needs_data()}
				</p>
			</div>
		</div>
	);
	return (
		<Panel icon={RiHeartPulseLine} title={m.metric_recovery()}>
			{size === "s" ? (
				<div className="flex h-full flex-col items-center justify-center gap-2 p-4">
					<Ring score={score} color={color} size={88} />
					<p className="font-medium text-sm">{v?.title ?? m.waiting_data()}</p>
				</div>
			) : size === "w" ? (
				<div className="grid h-full grid-cols-[auto_minmax(0,1fr)] items-center gap-5 px-5">
					<div className="flex flex-col items-center gap-1.5">
						<Ring score={score} color={color} size={88} />
						<p className="font-medium text-xs">{v?.title ?? m.waiting_data()}</p>
					</div>
					<Drivers current={current} />
				</div>
			) : size === "m" ? (
				<div className="flex h-full flex-col gap-4 p-5">
					{head(96)}
					<div className="mt-auto">
						<p className="mb-3 text-muted-foreground text-xs">{m.trend_14_days()}</p>
						<Trend scores={scores} today={today} height={130} />
					</div>
				</div>
			) : (
				<div className="grid h-full gap-8 p-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
					<div className="flex flex-col justify-between gap-4">
						{head(112)}
						<Drivers current={current} />
					</div>
					<div className="flex flex-col justify-end">
						<p className="mb-3 text-muted-foreground text-xs">{m.trend_14_days()}</p>
						<Trend scores={scores} today={today} height={220} />
					</div>
				</div>
			)}
		</Panel>
	);
}
