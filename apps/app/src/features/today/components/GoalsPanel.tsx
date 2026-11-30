import { RiFlag2Line } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Panel } from "#/components/Panel";
import { Button } from "#/components/ui/button";
import { meQuery } from "#/features/auth/services/authQueries";
import { m } from "#/paraglide/messages.js";
import { sleepDuration, wholeNumber } from "#/utils/format";

export function GoalsPanel() {
	const { data: me } = useSuspenseQuery(meQuery());
	const rows = [
		{ label: m.nav_sleep(), value: sleepDuration(me.goals.sleep_minutes) },
		{ label: m.goal_bedtime(), value: me.goals.bedtime ?? m.not_set() },
		{ label: m.goal_steps(), value: wholeNumber(me.goals.steps) },
		{ label: m.goal_zone(), value: `${me.goals.zone_minutes} min` },
	];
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
			<dl className="divide-y">
				{rows.map((row) => (
					<div key={row.label} className="flex h-12 items-center justify-between px-4 text-sm">
						<dt className="text-muted-foreground">{row.label}</dt>
						<dd className="font-medium tabular-nums">{row.value}</dd>
					</div>
				))}
			</dl>
		</Panel>
	);
}
