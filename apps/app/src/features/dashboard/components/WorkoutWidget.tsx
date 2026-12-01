import { RiArrowRightSLine, RiRunLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import { Panel } from "#/components/Panel";
import type { Workout } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { longDuration, wholeNumber } from "#/utils/format";
import type { WidgetSize } from "../size";
import { Stat } from "./parts";

export function WorkoutWidget({
	workout,
	size,
}: {
	workout: Workout | undefined;
	size: WidgetSize;
}) {
	if (!workout) {
		return (
			<Panel icon={RiRunLine} title={m.widget_workout()}>
				<p className="p-4 text-muted-foreground text-sm">{m.no_workout_week()}</p>
			</Panel>
		);
	}
	const when = new Intl.DateTimeFormat(getLocale(), {
		weekday: "long",
		day: "numeric",
		month: "long",
		timeZone: "UTC",
	}).format(new Date(`${workout.date}T12:00:00Z`));
	const stats = [
		{
			label: m.duration(),
			value:
				workout.active_seconds != null
					? longDuration(Math.round(workout.active_seconds / 60))
					: "—",
		},
		{
			label: m.distance(),
			value: workout.distance_m != null ? `${(workout.distance_m / 1000).toFixed(1)} km` : "—",
		},
		{
			label: m.avg_hr(),
			value: workout.avg_hr != null ? `${Math.round(workout.avg_hr)} bpm` : "—",
		},
		{
			label: m.active_kcal(),
			value: workout.kcal != null ? `${wholeNumber(Math.round(workout.kcal))} kcal` : "—",
		},
	];
	return (
		<Panel
			icon={RiRunLine}
			title={m.widget_workout()}
			action={
				<Link
					to="/workouts/$id"
					params={{ id: workout.id }}
					className="inline-flex items-center text-muted-foreground text-xs hover:text-foreground"
				>
					{m.details()}
					<RiArrowRightSLine className="size-4" />
				</Link>
			}
		>
			<div className="flex h-full flex-col justify-between gap-3 p-4">
				<div className="min-w-0">
					<p className="truncate font-medium text-lg tracking-tight">
						{workout.display_name ?? m.workout()}
					</p>
					<p className="mt-0.5 truncate text-muted-foreground text-sm first-letter:uppercase">
						{when}
					</p>
				</div>
				<dl className={`grid gap-3 ${size === "s" ? "grid-cols-2" : "grid-cols-4"}`}>
					{(size === "s" ? stats.slice(0, 2) : stats).map((s) => (
						<Stat key={s.label} label={s.label} value={s.value} />
					))}
				</dl>
			</div>
		</Panel>
	);
}
