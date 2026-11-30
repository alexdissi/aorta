import { fullDay } from "#/components/charts/axis";
import { TipRow, TipTitle } from "#/components/charts/ChartTip";
import type { ActivityInsights } from "#/features/insights/schemas/insights.schema";
import { m } from "#/paraglide/messages.js";
import { wholeNumber } from "#/utils/format";

type Day = ActivityInsights["days"][number];

export function DayTip({ day, goals }: { day: Day; goals: ActivityInsights["goals"] }) {
	if (day.steps == null && day.zone_minutes == null) {
		return (
			<>
				<TipTitle>{fullDay(day.date)}</TipTitle>
				<p className="text-muted-foreground">{m.waiting_data()}</p>
			</>
		);
	}
	return (
		<>
			<TipTitle>{fullDay(day.date)}</TipTitle>
			{day.steps != null && (
				<TipRow
					label={m.goal_steps()}
					value={`${wholeNumber(day.steps)} · ${Math.round((day.steps / Math.max(goals.steps, 1)) * 100)} %`}
				/>
			)}
			{day.zone_minutes != null && (
				<TipRow label={m.goal_zone()} value={`${day.zone_minutes} / ${goals.zone_minutes} min`} />
			)}
			{day.distance_m != null && (
				<TipRow label={m.distance()} value={`${(day.distance_m / 1000).toFixed(1)} km`} />
			)}
			{day.active_kcal != null && (
				<TipRow
					label={m.active_kcal()}
					value={`${wholeNumber(Math.round(day.active_kcal))} kcal`}
				/>
			)}
			{day.effort != null && <TipRow label={m.metric_effort()} value={`${day.effort} / 100`} />}
		</>
	);
}
