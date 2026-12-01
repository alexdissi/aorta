import { RiArrowRightSLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import type { Workout } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { clockDuration, paceLabel } from "../utils/route";
import { SPORT_DISTANCE, SPORT_ICON, sportOf } from "../utils/sport";

export function workoutSeconds(w: Workout): number {
	return w.active_seconds ?? (new Date(w.end).getTime() - new Date(w.start).getTime()) / 1000;
}

export function workoutDistance(w: Workout): number | null {
	return SPORT_DISTANCE[sportOf(w.activity_type)] && w.distance_m != null && w.distance_m >= 100
		? w.distance_m
		: null;
}

export function WorkoutRow({ workout: w }: { workout: Workout }) {
	const sport = sportOf(w.activity_type);
	const Icon = SPORT_ICON[sport];
	const seconds = workoutSeconds(w);
	const distance = workoutDistance(w);
	const when = new Intl.DateTimeFormat(getLocale(), {
		weekday: "short",
		day: "numeric",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
	}).format(new Date(w.start));
	const third =
		distance == null
			? null
			: sport === "ride"
				? `${(distance / 1000 / (seconds / 3600)).toFixed(1)} km/h`
				: `${paceLabel((seconds / distance) * 1000)} /km`;
	const cells = [
		{ label: m.duration(), value: clockDuration(seconds) },
		{
			label: m.distance(),
			value:
				distance != null
					? `${(distance / 1000).toLocaleString(getLocale(), { maximumFractionDigits: 2 })} km`
					: "—",
		},
		{ label: sport === "ride" ? m.avg_speed() : m.pace(), value: third ?? "—" },
		{ label: m.avg_hr(), value: w.avg_hr != null ? `${Math.round(w.avg_hr)} bpm` : "—" },
	];
	return (
		<Link
			to="/workouts/$id"
			params={{ id: w.id }}
			className="group grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 transition-colors hover:bg-foreground/[0.03] sm:grid-cols-[2.25rem_minmax(0,1fr)_repeat(4,6.5rem)_1rem]"
		>
			<span className="row-span-2 grid size-9 place-items-center rounded-full bg-effort/12 text-effort sm:row-span-1">
				<Icon className="size-[18px]" />
			</span>
			<span className="min-w-0">
				<span className="block truncate font-medium text-sm">{w.display_name ?? m.workout()}</span>
				<span className="block truncate text-muted-foreground text-xs first-letter:uppercase">
					{when}
				</span>
			</span>
			{cells.map((c, i) => (
				<span
					key={c.label}
					className={`hidden text-right text-sm tabular-nums sm:block ${c.value === "—" ? "text-muted-foreground/50" : ""} ${i === 0 ? "" : ""}`}
				>
					{c.value}
				</span>
			))}
			<RiArrowRightSLine className="hidden size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 sm:block" />
			<span className="col-start-2 col-end-4 flex gap-3 text-muted-foreground text-xs tabular-nums sm:hidden">
				{cells
					.filter((c) => c.value !== "—")
					.map((c) => (
						<span key={c.label}>{c.value}</span>
					))}
			</span>
		</Link>
	);
}

export function WorkoutListHeader() {
	return (
		<div className="hidden grid-cols-[2.25rem_minmax(0,1fr)_repeat(4,6.5rem)_1rem] gap-x-3 px-4 py-2.5 text-muted-foreground text-xs sm:grid">
			<span />
			<span>{m.workout()}</span>
			<span className="text-right">{m.duration()}</span>
			<span className="text-right">{m.distance()}</span>
			<span className="text-right">{m.pace()}</span>
			<span className="text-right">{m.avg_hr()}</span>
			<span />
		</div>
	);
}
