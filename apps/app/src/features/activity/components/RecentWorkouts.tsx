import { RiArrowRightSLine, RiRunLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Panel } from "#/components/Panel";
import { meQuery } from "#/features/auth/services/authQueries";
import { workoutsQuery } from "#/features/health/services/healthQueries";
import type { RangeDays } from "#/features/insights/schemas/insights.schema";
import { WorkoutRow } from "#/features/workouts/components/WorkoutRow";
import { periodRange } from "#/features/workouts/utils/period";
import { m } from "#/paraglide/messages.js";

const SHOWN = 5;

export function RecentWorkouts({ days }: { days: RangeDays }) {
	const { data: me } = useSuspenseQuery(meQuery());
	const { data: workouts } = useSuspenseQuery(workoutsQuery(periodRange(me.timezone, days)));
	const all = (
		<Link
			to="/workouts"
			search={{ period: undefined, sport: undefined }}
			className="inline-flex items-center gap-0.5 text-muted-foreground text-xs transition-colors hover:text-foreground"
		>
			{m.see_all_workouts()}
			<RiArrowRightSLine className="size-4" />
		</Link>
	);
	return (
		<Panel icon={RiRunLine} title={m.recent_workouts()} action={all}>
			{workouts.length === 0 ? (
				<p className="p-5 text-muted-foreground text-sm">{m.no_workouts()}</p>
			) : (
				<div className="divide-y">
					{workouts.slice(0, SHOWN).map((w) => (
						<WorkoutRow key={w.id} workout={w} />
					))}
				</div>
			)}
		</Panel>
	);
}
