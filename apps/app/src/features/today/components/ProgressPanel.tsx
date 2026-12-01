import { RiFlag2Line } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Panel } from "#/components/Panel";
import { Button } from "#/components/ui/button";
import { meQuery } from "#/features/auth/services/authQueries";
import type { HealthDay, SleepSession } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { sleepDuration, wholeNumber } from "#/utils/format";

function Row({
	label,
	value,
	goal,
	display,
	color,
}: {
	label: string;
	value: number | null;
	goal: number;
	display: (v: number) => string;
	color: string;
}) {
	const share = value != null ? Math.min(value / Math.max(goal, 1), 1) : 0;
	return (
		<div className="flex flex-1 flex-col justify-center px-4 py-3.5">
			<div className="flex items-baseline justify-between gap-3 text-sm">
				<span className="text-muted-foreground">{label}</span>
				<span className="tabular-nums">
					<span className="font-medium">{value != null ? display(value) : "—"}</span>
					<span className="text-muted-foreground"> / {display(goal)}</span>
				</span>
			</div>
			<div className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/8">
				<div
					className="h-full rounded-full transition-[width] duration-500"
					style={{ width: `${share * 100}%`, background: color }}
				/>
			</div>
			<p className="mt-1.5 text-muted-foreground text-xs tabular-nums">
				{value == null
					? m.goal_no_data()
					: value >= goal * 0.98
						? m.goal_reached()
						: m.goal_remaining({ value: display(goal - value) })}
			</p>
		</div>
	);
}

export function ProgressPanel({
	today,
	night,
}: {
	today: HealthDay | undefined;
	night: SleepSession | undefined;
}) {
	const { data: me } = useSuspenseQuery(meQuery());
	return (
		<Panel
			icon={RiFlag2Line}
			title={m.goals_title()}
			action={
				<Button variant="ghost" size="xs" render={<Link to="/goals" />}>
					{m.edit()}
				</Button>
			}
		>
			<div className="flex h-full flex-col divide-y">
				<Row
					label={m.progress_sleep()}
					value={night?.minutes_asleep ?? null}
					goal={me.goals.sleep_minutes}
					display={sleepDuration}
					color="var(--sleep)"
				/>
				<Row
					label={m.progress_steps()}
					value={today?.steps ?? null}
					goal={me.goals.steps}
					display={wholeNumber}
					color="var(--effort)"
				/>
				<Row
					label={m.progress_zone()}
					value={today?.zone_minutes ?? null}
					goal={me.goals.zone_minutes}
					display={(v) => `${v} min`}
					color="var(--effort)"
				/>
			</div>
		</Panel>
	);
}
