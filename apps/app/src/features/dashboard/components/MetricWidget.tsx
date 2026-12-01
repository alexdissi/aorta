import { RiFootprintLine, RiHeartLine, RiPulseLine } from "@remixicon/react";
import { fullDay } from "#/components/charts/axis";
import { BarChart } from "#/components/charts/BarChart";
import { TipRow, TipTitle } from "#/components/charts/ChartTip";
import { LineChart } from "#/components/charts/LineChart";
import { Panel } from "#/components/Panel";
import type { HealthDay } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { wholeNumber } from "#/utils/format";
import { trailing } from "../dates";
import type { WidgetSize } from "../size";
import { Big, MiniBars } from "./parts";

export type MetricKind = "hrv" | "resting_hr" | "steps";

const SPEC = {
	hrv: {
		icon: RiPulseLine,
		label: () => m.driver_hrv(),
		unit: "ms",
		pick: (d: HealthDay) => d.hrv_ms,
		higherIsBetter: true,
		color: "var(--sleep)",
		baseline: 0.8,
		step: 20,
	},
	resting_hr: {
		icon: RiHeartLine,
		label: () => m.driver_resting_hr(),
		unit: "bpm",
		pick: (d: HealthDay) => d.resting_hr,
		higherIsBetter: false,
		color: "#e0707a",
		baseline: 0.9,
		step: 20,
	},
	steps: {
		icon: RiFootprintLine,
		label: () => m.goal_steps(),
		unit: "",
		pick: (d: HealthDay) => d.steps,
		higherIsBetter: true,
		color: "var(--effort)",
		baseline: 0,
		step: 5000,
	},
} as const;

const DAYS = 14;

export function MetricWidget({
	kind,
	days,
	today,
	goal,
	size,
}: {
	kind: MetricKind;
	days: HealthDay[];
	today: string;
	goal?: number;
	size: WidgetSize;
}) {
	const spec = SPEC[kind];
	const show = (v: number) =>
		kind === "steps" ? wholeNumber(Math.round(v)) : String(Math.round(v));
	const byDate = new Map(days.map((d) => [d.date, spec.pick(d)]));
	const dates = trailing(today, DAYS);
	const values = dates.map((d) => byDate.get(d) ?? null);
	const value =
		kind === "steps" ? (byDate.get(today) ?? null) : (values.findLast((v) => v != null) ?? null);
	const past = values.slice(0, -1).filter((v): v is number => v != null);
	const average = past.length >= 3 ? past.reduce((a, b) => a + b, 0) / past.length : null;
	const change = value != null && average ? ((value - average) / average) * 100 : null;
	const good = change != null && (spec.higherIsBetter ? change >= 0 : change <= 0);
	const top =
		Math.ceil(Math.max(...values.map((v) => v ?? 0), goal ?? 0, 1) / (2 * spec.step)) *
		2 *
		spec.step;

	const head = (
		<div>
			<Big unit={kind === "steps" && goal ? `/ ${wholeNumber(goal)}` : spec.unit}>
				{value != null ? show(value) : "—"}
			</Big>
			<p className="mt-2 text-xs tabular-nums">
				{change != null ? (
					<>
						<span className={good ? "text-success-foreground" : "text-warning-foreground"}>
							{change >= 0 ? "+" : "−"}
							{Math.abs(Math.round(change))} %
						</span>
						<span className="text-muted-foreground"> {m.vs_average({ days: DAYS })}</span>
					</>
				) : (
					<span className="text-muted-foreground">{m.baseline_pending()}</span>
				)}
			</p>
		</div>
	);
	const mini = (count: number) => (
		<MiniBars
			dates={dates.slice(-count)}
			values={values.slice(-count)}
			color={spec.color}
			label={spec.label()}
			format={(v) => `${show(v)} ${spec.unit}`}
			baseline={spec.baseline}
		/>
	);
	return (
		<Panel icon={spec.icon} title={spec.label()}>
			{size === "s" ? (
				<div className="flex h-full flex-col gap-3 p-4">
					{head}
					{mini(7)}
				</div>
			) : size === "w" ? (
				<div className="grid h-full grid-cols-[10rem_minmax(0,1fr)] gap-5 p-4">
					<div className="flex flex-col justify-between">
						{head}
						<p className="text-muted-foreground text-xs">{m.last_14_days()}</p>
					</div>
					{mini(14)}
				</div>
			) : (
				<div className="flex h-full flex-col gap-4 p-5">
					{head}
					<div className="mt-auto">
						{kind !== "steps" ? (
							<LineChart
								points={dates.map((date, i) => ({ date, value: values[i] }))}
								lo={average != null ? Math.round(average * 0.95) : null}
								hi={average != null ? Math.round(average * 1.05) : null}
								color={spec.color}
								format={(v) => String(Math.round(v))}
								height={size === "l" ? 230 : 200}
								tip={(pt) => (
									<>
										<TipTitle>{fullDay(pt.date)}</TipTitle>
										{pt.value != null ? (
											<TipRow
												label={spec.label()}
												value={`${show(pt.value)} ${spec.unit}`}
												color={spec.color}
											/>
										) : (
											<p className="text-muted-foreground">{m.waiting_data()}</p>
										)}
									</>
								)}
							/>
						) : (
							<BarChart
								height={size === "l" ? 230 : 210}
								ticks={[0, top / 2, top]}
								format={(v) => (v === 0 ? "0" : `${Math.round(v / 1000)}k`)}
								references={
									kind === "steps" && goal
										? [
												{
													value: goal,
													label: m.goal_label({ value: wholeNumber(goal) }),
													dashed: true,
												},
											]
										: []
								}
								bars={dates.map((date, i) => {
									const v = values[i];
									return {
										date,
										segments: v != null ? [{ key: kind, value: v, color: spec.color }] : [],
										tip: (
											<>
												<TipTitle>{fullDay(date)}</TipTitle>
												{v != null ? (
													<TipRow
														label={spec.label()}
														value={`${show(v)} ${spec.unit}`}
														color={spec.color}
													/>
												) : (
													<p className="text-muted-foreground">{m.waiting_data()}</p>
												)}
											</>
										),
									};
								})}
							/>
						)}
					</div>
				</div>
			)}
		</Panel>
	);
}
