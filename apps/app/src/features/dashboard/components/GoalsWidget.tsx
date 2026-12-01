import { RiFlag2Line } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import { Panel } from "#/components/Panel";
import type { User } from "#/features/auth/schemas/auth.schema";
import type { HealthDay, SleepSession } from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { sleepDuration, wholeNumber } from "#/utils/format";
import type { WidgetSize } from "../size";
import { Ring } from "./parts";

export function GoalsWidget({
	me,
	day,
	night,
	size,
}: {
	me: User;
	day: HealthDay | undefined;
	night: SleepSession | undefined;
	size: WidgetSize;
}) {
	const rows = [
		{
			key: "sleep",
			label: m.progress_sleep(),
			value: night?.minutes_asleep ?? null,
			goal: me.goals.sleep_minutes,
			show: sleepDuration,
			color: "var(--sleep)",
		},
		{
			key: "steps",
			label: m.progress_steps(),
			value: day?.steps ?? null,
			goal: me.goals.steps,
			show: wholeNumber,
			color: "var(--effort)",
		},
		{
			key: "zone",
			label: m.progress_zone(),
			value: day?.zone_minutes ?? null,
			goal: me.goals.zone_minutes,
			show: (v: number) => `${v} min`,
			color: "#3fb67f",
		},
	];
	const share = (r: (typeof rows)[number]) =>
		r.value != null ? Math.min(r.value / Math.max(r.goal, 1), 1) : 0;
	return (
		<Panel
			icon={RiFlag2Line}
			title={m.goals_title()}
			action={
				<Link to="/goals" className="text-muted-foreground text-xs hover:text-foreground">
					{m.edit()}
				</Link>
			}
		>
			{size === "s" ? (
				<ul className="flex h-full flex-col justify-center gap-3 p-4">
					{rows.map((r) => (
						<li key={r.key} className="flex items-center gap-3 text-sm">
							<span
								className="relative size-2.5 shrink-0 rounded-full"
								style={{
									background: share(r) >= 0.98 ? r.color : "transparent",
									boxShadow: `inset 0 0 0 1.5px ${r.color}`,
								}}
							/>
							<span className="min-w-0 flex-1 truncate text-muted-foreground">{r.label}</span>
							<span className="font-medium tabular-nums">{Math.round(share(r) * 100)} %</span>
						</li>
					))}
				</ul>
			) : size === "w" ? (
				<div className="grid h-full grid-cols-3 items-center divide-x py-4">
					{rows.map((r) => (
						<div key={r.key} className="flex flex-col items-center gap-2 px-2 text-center">
							<Ring score={Math.round(share(r) * 100)} color={r.color} size={72} stroke={7} />
							<p className="text-muted-foreground text-xs">{r.label}</p>
						</div>
					))}
				</div>
			) : (
				<div className="flex h-full flex-col divide-y">
					{rows.map((r) => (
						<div key={r.key} className="flex flex-1 flex-col justify-center px-5 py-3">
							<div className="flex items-baseline justify-between gap-3 text-sm">
								<span className="text-muted-foreground">{r.label}</span>
								<span className="tabular-nums">
									<span className="font-medium">{r.value != null ? r.show(r.value) : "—"}</span>
									<span className="text-muted-foreground"> / {r.show(r.goal)}</span>
								</span>
							</div>
							<div className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/8">
								<div
									className="h-full rounded-full"
									style={{ width: `${share(r) * 100}%`, background: r.color }}
								/>
							</div>
							<p className="mt-1.5 text-muted-foreground text-xs tabular-nums">
								{r.value == null
									? m.goal_no_data()
									: r.value >= r.goal * 0.98
										? m.goal_reached()
										: m.goal_remaining({ value: r.show(r.goal - r.value) })}
							</p>
						</div>
					))}
				</div>
			)}
		</Panel>
	);
}
