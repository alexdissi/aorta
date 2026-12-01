import { RiArrowRightSLine, RiRunLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import { fullDay } from "#/components/charts/axis";
import { BarChart } from "#/components/charts/BarChart";
import { TipRow, TipTitle } from "#/components/charts/ChartTip";
import { Panel } from "#/components/Panel";
import type { HealthDay, ScoreDay, Workout } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { wholeNumber } from "#/utils/format";
import { trailing } from "../dates";
import type { WidgetSize } from "../size";
import { Big, Stat } from "./parts";

const word = (v: number) =>
	v < 34 ? m.effort_calm() : v < 67 ? m.effort_moderate() : m.effort_intense();

export function EffortWidget({
	today,
	day,
	scores,
	workout,
	size,
}: {
	today: string;
	day: HealthDay | undefined;
	scores: ScoreDay[];
	workout: Workout | undefined;
	size: WidgetSize;
}) {
	const score = scores.find((s) => s.date === today)?.effort ?? null;
	const head = (
		<div>
			<div className="flex items-end justify-between gap-3">
				<Big unit="/ 100">{score ?? "—"}</Big>
				{score != null && <p className="font-medium text-sm">{word(score)}</p>}
			</div>
			<div className="mt-3 h-1.5 rounded-full bg-foreground/[0.06]">
				<div className="h-full rounded-full bg-effort" style={{ width: `${score ?? 0}%` }} />
			</div>
		</div>
	);
	const stats = (
		<dl className="grid grid-cols-3 gap-3">
			<Stat label={m.goal_steps()} value={day?.steps != null ? wholeNumber(day.steps) : "—"} />
			<Stat
				label={m.distance()}
				value={day?.distance_m != null ? `${(day.distance_m / 1000).toFixed(1)} km` : "—"}
			/>
			<Stat
				label={m.active_kcal()}
				value={day?.active_kcal != null ? `${wholeNumber(Math.round(day.active_kcal))} kcal` : "—"}
			/>
		</dl>
	);
	const byDate = new Map(scores.map((s) => [s.date, s.effort]));
	const chart = (height: number) => (
		<BarChart
			ticks={[0, 50, 100]}
			format={String}
			height={height}
			bars={trailing(today, 14).map((date) => {
				const v = byDate.get(date) ?? null;
				return {
					date,
					segments: v != null ? [{ key: "e", value: Math.max(v, 1), color: "var(--effort)" }] : [],
					tip: (
						<>
							<TipTitle>{fullDay(date)}</TipTitle>
							{v != null ? (
								<TipRow label={m.metric_effort()} value={v} color="var(--effort)" />
							) : (
								<p className="text-muted-foreground">{m.waiting_data()}</p>
							)}
						</>
					),
				};
			})}
		/>
	);
	const session = workout && (
		<Link
			to="/workouts/$id"
			params={{ id: workout.id }}
			className="flex items-center justify-between gap-3 rounded-lg bg-foreground/[0.04] px-3 py-2.5 text-sm transition-colors hover:bg-foreground/[0.07]"
		>
			<span className="truncate font-medium">{workout.display_name ?? m.workout()}</span>
			<span className="shrink-0 text-muted-foreground tabular-nums">
				{workout.active_seconds != null && `${Math.round(workout.active_seconds / 60)} min`}
				{workout.distance_m != null && ` · ${(workout.distance_m / 1000).toFixed(1)} km`}
			</span>
			<RiArrowRightSLine className="size-4 shrink-0 text-muted-foreground" />
		</Link>
	);
	return (
		<Panel icon={RiRunLine} title={m.metric_effort()}>
			{size === "s" ? (
				<div className="flex h-full flex-col justify-between p-4">
					{head}
					<dl className="grid grid-cols-2 gap-3">
						<Stat
							label={m.goal_steps()}
							value={day?.steps != null ? wholeNumber(day.steps) : "—"}
						/>
						<Stat
							label={m.distance()}
							value={day?.distance_m != null ? `${(day.distance_m / 1000).toFixed(1)} km` : "—"}
						/>
					</dl>
				</div>
			) : size === "w" ? (
				<div className="flex h-full flex-col justify-between p-4">
					{head}
					{stats}
				</div>
			) : size === "m" ? (
				<div className="flex h-full flex-col gap-4 p-5">
					{head}
					{stats}
					{session}
					<div className="mt-auto">{chart(80)}</div>
				</div>
			) : (
				<div className="grid h-full gap-8 p-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
					<div className="flex flex-col justify-between gap-4">
						{head}
						<p className="text-muted-foreground text-xs">{m.effort_explain()}</p>
						{stats}
						{session}
					</div>
					<div className="flex flex-col justify-end">
						<p className="mb-3 text-muted-foreground text-xs">{m.last_14_days()}</p>
						{chart(220)}
					</div>
				</div>
			)}
		</Panel>
	);
}
