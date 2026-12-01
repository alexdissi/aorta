import { RiArrowRightSLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { PageLayout } from "#/components/layout/PageLayout";
import { StatCard, StatRow } from "#/components/StatCard";
import { Button } from "#/components/ui/button";
import { meQuery } from "#/features/auth/services/authQueries";
import type { Workout } from "#/features/health/schemas/health.schema";
import { workoutsQuery } from "#/features/health/services/healthQueries";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { longDuration } from "#/utils/format";
import { PERIODS, type Period, type SportFilter } from "../schemas/list.schema";
import { periodRange } from "../utils/period";
import { SPORT_ICON, type SportKind, sportOf } from "../utils/sport";
import { WorkoutListHeader, WorkoutRow, workoutDistance, workoutSeconds } from "./WorkoutRow";

const route = getRouteApi("/_app/workouts/");
const WEEKS_STEP = 8;
const EXPANDED = 2;

const SPORT_LABEL: Record<SportKind, () => string> = {
	run: m.sport_run,
	walk: m.sport_walk,
	ride: m.sport_ride,
	swim: m.sport_swim,
	racket: m.sport_racket,
	strength: m.sport_strength,
	other: m.sport_other,
};

function mondayOf(iso: string): string {
	const d = new Date(`${iso}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
	return d.toISOString().slice(0, 10);
}

function totals(items: Workout[]) {
	return {
		count: items.length,
		minutes: items.reduce((s, w) => s + workoutSeconds(w), 0) / 60,
		meters: items.reduce((s, w) => s + (workoutDistance(w) ?? 0), 0),
		kcal: items.reduce((s, w) => s + (w.kcal ?? 0), 0),
	};
}

const km = (meters: number) =>
	`${(meters / 1000).toLocaleString(getLocale(), { maximumFractionDigits: 1 })} km`;

function PeriodTabs({ value }: { value: Period }) {
	const label: Record<Period, string> = {
		"30": m.range_days({ days: "30" }),
		"90": m.range_days({ days: "90" }),
		"180": m.period_6m(),
		"365": m.period_1y(),
	};
	return (
		<div className="inline-flex rounded-lg border bg-card p-0.5" role="tablist">
			{PERIODS.map((p) => (
				<Link
					key={p}
					to="."
					search={(s) => ({ ...s, period: p })}
					role="tab"
					aria-selected={value === p}
					className="rounded-md px-3 py-1 text-muted-foreground text-sm tabular-nums transition-colors hover:text-foreground aria-selected:bg-accent aria-selected:font-medium aria-selected:text-foreground"
				>
					{label[p]}
				</Link>
			))}
		</div>
	);
}

export function WorkoutsContent() {
	const { period = "90", sport = "all" } = route.useSearch();
	const { data: me } = useSuspenseQuery(meQuery());
	const { data: all } = useSuspenseQuery(workoutsQuery(periodRange(me.timezone, period)));
	const [weeks, setWeeks] = useState(WEEKS_STEP);
	const [open, setOpen] = useState<Set<string>>(new Set());
	const counts = new Map<SportKind, number>();
	for (const w of all)
		counts.set(sportOf(w.activity_type), (counts.get(sportOf(w.activity_type)) ?? 0) + 1);
	const sports = [...counts.entries()].sort((a, b) => b[1] - a[1]);
	const items = sport === "all" ? all : all.filter((w) => sportOf(w.activity_type) === sport);
	const sum = totals(items);
	const groups = new Map<string, Workout[]>();
	for (const w of items) {
		const key = mondayOf(w.date);
		groups.set(key, [...(groups.get(key) ?? []), w]);
	}
	const ordered = [...groups.entries()];
	const weekLabel = new Intl.DateTimeFormat(getLocale(), {
		day: "numeric",
		month: "long",
		timeZone: "UTC",
	});
	const chip = (active: boolean) =>
		`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${active ? "border-foreground bg-foreground text-background" : "bg-card text-muted-foreground hover:text-foreground"}`;

	return (
		<PageLayout
			title={m.nav_workouts()}
			description={m.workouts_desc()}
			actions={<PeriodTabs value={period} />}
		>
			<div className="space-y-4">
				<StatRow>
					<StatCard label={m.workouts_title()} value={sum.count} />
					<StatCard label={m.total_time()} value={longDuration(sum.minutes)} />
					<StatCard label={m.total_distance()} value={sum.meters > 0 ? km(sum.meters) : "—"} />
					<StatCard
						label={m.calories_active()}
						value={`${Math.round(sum.kcal).toLocaleString(getLocale())} kcal`}
					/>
				</StatRow>
				<div className="flex flex-wrap gap-2">
					<Link
						to="."
						search={(s) => ({ ...s, sport: undefined })}
						className={chip(sport === "all")}
					>
						{m.all_sports()}
						<span className="tabular-nums opacity-60">{all.length}</span>
					</Link>
					{sports.map(([kind, count]) => {
						const Icon = SPORT_ICON[kind];
						return (
							<Link
								key={kind}
								to="."
								search={(s) => ({ ...s, sport: kind as SportFilter })}
								className={chip(sport === kind)}
							>
								<Icon className="size-4" />
								{SPORT_LABEL[kind]()}
								<span className="tabular-nums opacity-60">{count}</span>
							</Link>
						);
					})}
				</div>
				{ordered.length === 0 ? (
					<p className="rounded-2xl border bg-card p-8 text-center text-muted-foreground text-sm">
						{m.no_workouts()}
					</p>
				) : (
					<div className="space-y-4">
						{ordered.slice(0, weeks).map(([monday, list], index) => {
							const t = totals(list);
							const expanded = index < EXPANDED || open.has(monday);
							const kinds = [...new Set(list.map((w) => sportOf(w.activity_type)))];
							return (
								<section
									key={monday}
									className="overflow-hidden rounded-2xl border bg-card shadow-xs/5"
								>
									<button
										type="button"
										disabled={index < EXPANDED}
										onClick={() =>
											setOpen((prev) => {
												const next = new Set(prev);
												if (next.has(monday)) next.delete(monday);
												else next.add(monday);
												return next;
											})
										}
										className="flex w-full flex-wrap items-center justify-between gap-2 bg-muted/40 px-4 py-3 text-left enabled:hover:bg-muted/70"
									>
										<span className="flex items-center gap-2 font-medium text-sm">
											{index >= EXPANDED && (
												<RiArrowRightSLine
													className={`size-4 text-muted-foreground transition-transform ${expanded ? "rotate-90" : ""}`}
												/>
											)}
											{m.week_of({ date: weekLabel.format(new Date(`${monday}T12:00:00Z`)) })}
											<span className="flex gap-1 text-muted-foreground">
												{kinds.map((k) => {
													const Icon = SPORT_ICON[k];
													return <Icon key={k} className="size-3.5" />;
												})}
											</span>
										</span>
										<span className="text-muted-foreground text-xs tabular-nums">
											{(t.count === 1 ? m.workouts_count_one : m.workouts_count)({
												count: t.count,
											})}{" "}
											· {longDuration(t.minutes)}
											{t.meters > 0 && ` · ${km(t.meters)}`}
										</span>
									</button>
									{expanded && (
										<>
											<div className="border-t">
												<WorkoutListHeader />
											</div>
											<div className="divide-y border-t">
												{list.map((w) => (
													<WorkoutRow key={w.id} workout={w} />
												))}
											</div>
										</>
									)}
								</section>
							);
						})}
						{ordered.length > weeks && (
							<Button
								variant="outline"
								className="w-full"
								onClick={() => setWeeks((w) => w + WEEKS_STEP)}
							>
								{m.show_more_weeks()}
							</Button>
						)}
					</div>
				)}
			</div>
		</PageLayout>
	);
}
