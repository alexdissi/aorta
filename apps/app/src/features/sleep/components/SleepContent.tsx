import { RiDonutChartLine, RiMoonClearLine, RiTimeLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { BarChart } from "#/components/charts/BarChart";
import { minuteTicks } from "#/components/charts/scale";
import { PageLayout } from "#/components/layout/PageLayout";
import { Panel } from "#/components/Panel";
import { RangeTabs } from "#/components/RangeTabs";
import { StatCard, StatRow } from "#/components/StatCard";
import { Highlights } from "#/features/insights/components/Highlights";
import { sleepInsightsQuery } from "#/features/insights/services/insightsQueries";
import { m } from "#/paraglide/messages.js";
import { hoursTick, longDuration, sleepDuration } from "#/utils/format";
import { NightTip } from "./NightTip";
import { ScheduleChart } from "./ScheduleChart";
import { ScoreParts } from "./ScoreParts";
import { STAGE_COLORS } from "./stages";
import { TypicalPanel } from "./TypicalPanel";

const route = getRouteApi("/_app/sleep");

function regularityLevel(sd: number | null): string {
	if (sd == null) return m.baseline_pending();
	if (sd <= 30) return m.level_regular();
	if (sd <= 60) return m.level_fair();
	return m.level_irregular();
}

export function SleepContent() {
	const { days = "14" } = route.useSearch();
	const { data } = useSuspenseQuery(sleepInsightsQuery(days));
	const lastNight = data.nights.findLast((n) => n.asleep != null && !n.partial);
	const recorded = data.nights.filter((n) => n.asleep != null && !n.partial);
	const debt = {
		total: Math.max(
			recorded.reduce((sum, n) => sum + data.goal_minutes - (n.asleep ?? 0), 0),
			0,
		),
		nights: recorded.length,
	};
	const bars = data.nights.map((n) => ({
		date: n.date,
		tip: <NightTip night={n} goal={data.goal_minutes} />,
		segments:
			n.asleep == null
				? []
				: n.partial
					? [
							{
								key: "partial",
								value: n.asleep,
								color: "color-mix(in srgb, var(--foreground) 18%, transparent)",
							},
						]
					: [
							{ key: "deep", value: n.deep ?? 0, color: STAGE_COLORS.deep },
							{ key: "rem", value: n.rem ?? 0, color: STAGE_COLORS.rem },
							{ key: "light", value: n.light ?? 0, color: STAGE_COLORS.light },
							{ key: "awake", value: n.awake ?? 0, color: STAGE_COLORS.awake },
						],
	}));
	const longest = Math.max(
		data.goal_minutes,
		...data.nights.map((n) => (n.asleep ?? 0) + (n.awake ?? 0)),
	);
	const legend = (["deep", "rem", "light", "awake"] as const).map((k) => ({
		key: k,
		color: STAGE_COLORS[k],
		label: { deep: m.stage_deep, rem: m.stage_rem, light: m.stage_light, awake: m.stage_awake }[
			k
		](),
	}));
	if (data.nights.some((n) => n.partial)) {
		legend.push({
			key: "partial" as never,
			color: "color-mix(in srgb, var(--foreground) 18%, transparent)",
			label: m.legend_partial(),
		});
	}
	const references = [
		{
			value: data.goal_minutes,
			label: m.goal_ref({ value: hoursTick(data.goal_minutes) }),
			dashed: true,
		},
	];

	return (
		<PageLayout
			title={m.nav_sleep()}
			description={m.sleep_page_desc()}
			actions={<RangeTabs value={days} />}
		>
			<div className="space-y-4">
				<StatRow>
					<StatCard
						label={m.avg_sleep()}
						value={data.avg_asleep != null ? sleepDuration(data.avg_asleep) : "—"}
						detail={m.goal_is({ goal: sleepDuration(data.goal_minutes) })}
					/>
					<StatCard
						label={m.sleep_debt_range({ days })}
						value={longDuration(debt.total)}
						detail={
							debt.nights > 0
								? m.debt_range_detail({
										nights: debt.nights,
										per: longDuration(debt.total / debt.nights),
									})
								: m.no_night_recorded()
						}
					/>
					<StatCard
						label={m.regularity()}
						value={
							data.consistency_minutes != null
								? `± ${Math.round(data.consistency_minutes)} min`
								: "—"
						}
						detail={`${regularityLevel(data.consistency_minutes)}${data.avg_bed && data.avg_wake ? ` · ${m.usual_window({ bed: data.avg_bed, wake: data.avg_wake })}` : ""}`}
					/>
					<StatCard
						label={m.suggested_bedtime()}
						value={data.suggested_bedtime ?? "—"}
						detail={m.suggested_detail()}
					/>
				</StatRow>
				<Highlights items={data.highlights} />
				<Panel icon={RiMoonClearLine} title={m.nights_title()}>
					<div className="p-5">
						<BarChart
							bars={bars}
							ticks={minuteTicks(longest)}
							format={hoursTick}
							references={references}
							legend={legend}
							height={240}
						/>
					</div>
				</Panel>
				<Panel
					icon={RiTimeLine}
					title={m.schedule_title_last()}
					action={
						data.consistency_minutes != null ? (
							<span className="hidden text-muted-foreground text-xs tabular-nums sm:inline">
								{m.regularity()} ± {Math.round(data.consistency_minutes)} min
							</span>
						) : undefined
					}
				>
					<div className="p-5">
						<ScheduleChart nights={data.nights} usualBed={data.avg_bed} usualWake={data.avg_wake} />
					</div>
				</Panel>
				<div className="grid items-stretch gap-4 lg:grid-cols-2">
					<Panel
						icon={RiDonutChartLine}
						title={m.score_parts_title()}
						action={
							lastNight?.score != null ? (
								<span className="text-sm tabular-nums">
									{lastNight.score}
									<span className="text-muted-foreground"> / 100</span>
								</span>
							) : undefined
						}
					>
						<div className="flex h-full flex-col justify-between gap-5 p-5">
							{lastNight?.parts && lastNight.asleep != null ? (
								<ScoreParts
									parts={lastNight.parts}
									night={{
										asleep: lastNight.asleep,
										deep: lastNight.deep ?? 0,
										rem: lastNight.rem ?? 0,
										efficiency: lastNight.efficiency,
										goal: data.goal_minutes,
									}}
								/>
							) : (
								<p className="text-muted-foreground text-sm">{m.no_night_recorded()}</p>
							)}
							<p className="text-muted-foreground text-xs">{m.score_compare_note()}</p>
						</div>
					</Panel>
					<TypicalPanel data={data} night={lastNight} />
				</div>
			</div>
		</PageLayout>
	);
}
