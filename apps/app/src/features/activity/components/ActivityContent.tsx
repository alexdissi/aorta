import { RiFlashlightLine, RiFootprintLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { BarChart } from "#/components/charts/BarChart";
import { niceTicks } from "#/components/charts/scale";
import { PageLayout } from "#/components/layout/PageLayout";
import { Panel } from "#/components/Panel";
import { RangeTabs } from "#/components/RangeTabs";
import { StatCard, StatRow } from "#/components/StatCard";
import { Highlights } from "#/features/insights/components/Highlights";
import { activityInsightsQuery } from "#/features/insights/services/insightsQueries";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { longDuration, wholeNumber } from "#/utils/format";
import { ByTypePanel } from "./ByTypePanel";
import { DayTip } from "./DayTip";
import { RecentWorkouts } from "./RecentWorkouts";

const route = getRouteApi("/_app/activity");

function loadLabel(ratio: number | null): string {
	if (ratio == null) return m.load_pending();
	if (ratio < 0.8) return m.load_low();
	if (ratio <= 1.3) return m.load_ideal();
	if (ratio <= 1.5) return m.load_high();
	return m.load_risky();
}

export function ActivityContent() {
	const { days = "14" } = route.useSearch();
	const { data } = useSuspenseQuery(activityInsightsQuery(days));
	const steps = data.days.map((d) => ({
		date: d.date,
		tip: <DayTip day={d} goals={data.goals} />,
		segments:
			d.steps != null
				? [
						{
							key: "steps",
							value: d.steps,
							color:
								d.steps >= data.goals.steps
									? "var(--effort)"
									: "color-mix(in srgb, var(--effort) 55%, transparent)",
						},
					]
				: [],
	}));
	const zones = data.days.map((d) => ({
		date: d.date,
		tip: <DayTip day={d} goals={data.goals} />,
		segments:
			d.zone_minutes != null
				? [{ key: "zone", value: d.zone_minutes, color: "var(--effort)" }]
				: [],
	}));
	const stepValues = data.days.flatMap((d) => (d.steps != null ? [d.steps] : []));
	const stepAvg = stepValues.length
		? stepValues.reduce((a, b) => a + b, 0) / stepValues.length
		: null;
	const stepTicks = niceTicks(Math.max(data.goals.steps, ...stepValues));
	const zoneTicks = niceTicks(
		Math.max(data.goals.zone_minutes, ...data.days.map((d) => d.zone_minutes ?? 0)),
	);
	const compact = (v: number) =>
		v >= 1000
			? `${(v / 1000).toLocaleString(getLocale(), { maximumFractionDigits: 1 })} k`
			: String(v);
	const stepRefs = [
		{
			value: data.goals.steps,
			label: m.goal_ref({ value: wholeNumber(data.goals.steps) }),
			dashed: true,
		},
		...(stepAvg != null
			? [{ value: stepAvg, label: m.avg_line({ value: wholeNumber(Math.round(stepAvg)) }) }]
			: []),
	];
	const zoneDays = data.days.filter((d) => d.zone_minutes != null);
	const zonePerWeek = zoneDays.length
		? (zoneDays.reduce((a, d) => a + (d.zone_minutes ?? 0), 0) / zoneDays.length) * 7
		: 0;

	return (
		<PageLayout
			title={m.nav_activity()}
			description={m.activity_page_desc()}
			actions={<RangeTabs value={days} />}
		>
			<div className="space-y-4">
				<StatRow>
					<StatCard
						label={m.steps_avg_label()}
						value={stepAvg != null ? wholeNumber(Math.round(stepAvg)) : "—"}
						detail={m.vs_goal_over_range({ goal: wholeNumber(data.goals.steps), days })}
					/>
					<StatCard
						label={m.zone_per_week()}
						value={`${Math.round(zonePerWeek)} min`}
						detail={m.zone_week_detail({
							share: Math.round((zonePerWeek / Math.max(data.zone_week_goal, 1)) * 100),
							goal: data.zone_week_goal,
						})}
					/>
					<StatCard
						label={m.training_load()}
						value={data.load_ratio != null ? data.load_ratio.toFixed(2) : "—"}
						detail={loadLabel(data.load_ratio)}
						hint={m.load_scale()}
					/>
					<StatCard
						label={m.workouts_title()}
						value={data.workout_count}
						detail={m.workouts_over_range({ time: longDuration(data.workout_minutes), days })}
					/>
				</StatRow>
				<Highlights items={data.highlights} />
				<Panel icon={RiFootprintLine} title={m.steps_title()}>
					<div className="p-5">
						<BarChart
							bars={steps}
							ticks={stepTicks}
							format={compact}
							references={stepRefs}
							height={240}
						/>
					</div>
				</Panel>
				<div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
					<Panel icon={RiFlashlightLine} title={m.zone_title()}>
						<div className="flex h-full flex-col justify-center p-5">
							<BarChart
								bars={zones}
								ticks={zoneTicks}
								format={(v) => `${v}`}
								references={[
									{
										value: data.goals.zone_minutes,
										label: m.goal_ref({ value: `${data.goals.zone_minutes} min` }),
										dashed: true,
									},
								]}
								height={230}
							/>
						</div>
					</Panel>
					<ByTypePanel types={data.by_type} />
				</div>
				<RecentWorkouts days={days} />
			</div>
		</PageLayout>
	);
}
