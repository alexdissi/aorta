import { RiArrowRightSLine, RiRunLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import { Panel } from "#/components/Panel";
import type { HealthDay, Workout } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { wholeNumber } from "#/utils/format";

const shortDay = (date: string) =>
	new Intl.DateTimeFormat(getLocale(), {
		weekday: "short",
		day: "numeric",
		month: "short",
		timeZone: "UTC",
	}).format(new Date(`${date}T12:00:00Z`));

export function EffortPanel({
	today,
	score,
	workout,
}: {
	today: HealthDay | undefined;
	score: number | null;
	workout: Workout | undefined;
}) {
	const stats = [
		{ label: m.goal_steps(), value: today?.steps != null ? wholeNumber(today.steps) : "—" },
		{
			label: m.distance(),
			value: today?.distance_m != null ? `${(today.distance_m / 1000).toFixed(1)} km` : "—",
		},
		{
			label: m.active_kcal(),
			value:
				today?.active_kcal != null ? `${wholeNumber(Math.round(today.active_kcal))} kcal` : "—",
		},
	];
	return (
		<Panel icon={RiRunLine} title={m.metric_effort()}>
			<div className="p-5">
				<div className="flex items-end justify-between gap-4">
					<p className="font-light text-[40px] tabular-nums leading-none tracking-[-0.04em]">
						{score ?? "—"}
						<span className="ml-1 text-base text-muted-foreground tracking-normal">/ 100</span>
					</p>
					{score != null && (
						<p className="font-medium text-sm">
							{score < 34 ? m.effort_calm() : score < 67 ? m.effort_moderate() : m.effort_intense()}
						</p>
					)}
				</div>
				<div className="mt-3 h-1.5 rounded-full bg-foreground/[0.06]">
					<div className="h-full rounded-full bg-effort" style={{ width: `${score ?? 0}%` }} />
				</div>
				<p className="mt-2 text-muted-foreground text-xs">{m.effort_explain()}</p>
				<dl className="mt-5 grid grid-cols-3 gap-3 border-t pt-4">
					{stats.map((s) => (
						<div key={s.label}>
							<dt className="text-muted-foreground text-xs">{s.label}</dt>
							<dd className="mt-1 font-medium text-sm tabular-nums">{s.value}</dd>
						</div>
					))}
				</dl>
				{workout && (
					<Link
						to="/workouts/$id"
						params={{ id: workout.id }}
						className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-foreground/[0.04] px-3 py-2.5 text-sm transition-colors hover:bg-foreground/[0.07]"
					>
						<span className="truncate">
							<span className="font-medium">{workout.display_name ?? m.workout()}</span>
							<span className="text-muted-foreground"> · {shortDay(workout.date)}</span>
						</span>
						<span className="shrink-0 text-muted-foreground tabular-nums">
							{workout.active_seconds != null && `${Math.round(workout.active_seconds / 60)} min`}
							{workout.distance_m != null && ` · ${(workout.distance_m / 1000).toFixed(1)} km`}
							{workout.avg_hr != null && ` · ${Math.round(workout.avg_hr)} bpm`}
						</span>
						<RiArrowRightSLine className="size-4 shrink-0 text-muted-foreground" />
					</Link>
				)}
			</div>
		</Panel>
	);
}
