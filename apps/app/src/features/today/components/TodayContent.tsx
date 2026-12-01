import {
	RiHeartPulseLine,
	RiLayoutMasonryLine,
	RiMoonClearLine,
	RiRunLine,
} from "@remixicon/react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PageLayout } from "#/components/layout/PageLayout";
import { Panel } from "#/components/Panel";
import { Button } from "#/components/ui/button";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { meQuery } from "#/features/auth/services/authQueries";
import { DashboardGrid } from "#/features/dashboard/components/DashboardGrid";
import { saveDashboardMutation } from "#/features/dashboard/services/dashboardQueries";
import { DEFAULT_LAYOUT, layoutOf } from "#/features/dashboard/widgets";
import {
	daysQuery,
	scoresQuery,
	sleepQuery,
	workoutsQuery,
} from "#/features/health/services/healthQueries";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { todayRanges } from "../ranges";
import { EmptyMetric } from "./EmptyMetric";
import { GoalsPanel } from "./GoalsPanel";
import { SetupPanel } from "./SetupPanel";
import { SyncingPanel } from "./SyncingPanel";

function EmptyDashboard() {
	return (
		<>
			<div className="grid gap-4 lg:grid-cols-3">
				<Panel icon={RiHeartPulseLine} title={m.metric_recovery()} className="lg:col-span-2">
					<EmptyMetric description={m.metric_recovery_desc()} tall />
				</Panel>
				<GoalsPanel />
			</div>
			<div className="grid items-stretch gap-4 md:grid-cols-2">
				<Panel icon={RiMoonClearLine} title={m.metric_sleep()}>
					<EmptyMetric description={m.metric_sleep_desc()} />
				</Panel>
				<Panel icon={RiRunLine} title={m.metric_effort()}>
					<EmptyMetric description={m.metric_effort_desc()} />
				</Panel>
			</div>
		</>
	);
}

export function TodayContent() {
	const { data: me } = useSuspenseQuery(meQuery());
	const queryClient = useQueryClient();
	const save = useMutation(saveDashboardMutation(queryClient));
	const [editing, setEditing] = useState(false);
	const { data: providers } = useSuspenseQuery(healthProvidersQuery());
	const { today, trend, week } = todayRanges(me.timezone);
	const { data: scores } = useSuspenseQuery(scoresQuery(trend));
	const { data: days } = useSuspenseQuery(daysQuery(trend));
	const { data: nights } = useSuspenseQuery(sleepQuery(trend));
	const { data: workouts } = useSuspenseQuery(workoutsQuery(week));

	const connections = providers.flatMap((p) => (p.connection ? [p.connection] : []));
	const syncing = connections.some((c) => c.syncing);
	const hasData = scores.length > 0 || days.length > 0;
	const date = new Intl.DateTimeFormat(getLocale(), {
		weekday: "long",
		day: "numeric",
		month: "long",
		timeZone: me.timezone,
	}).format(new Date());
	const todayDay = days.find((d) => d.date === today);
	const night =
		nights
			.filter((n) => n.wake_day === today)
			.sort((a, b) => b.minutes_asleep - a.minutes_asleep)[0] ?? nights.at(-1);
	const nightScores = scores.find((s) => s.date === night?.wake_day);
	const todayScore = scores.find((s) => s.date === today);

	const layout = layoutOf(me.dashboard);
	const actions = hasData ? (
		editing ? (
			<div className="flex items-center gap-2">
				<Button variant="ghost" size="sm" onClick={() => save.mutate(DEFAULT_LAYOUT)}>
					{m.widget_reset()}
				</Button>
				<Button size="sm" onClick={() => setEditing(false)}>
					{m.done()}
				</Button>
			</div>
		) : (
			<Button variant="outline" size="sm" onClick={() => setEditing(true)}>
				<RiLayoutMasonryLine />
				{m.widget_customize()}
			</Button>
		)
	) : undefined;

	return (
		<PageLayout
			title={m.nav_today()}
			description={editing ? m.widget_editing_hint() : date}
			actions={actions}
		>
			<div className="space-y-4">
				{connections.length === 0 && <SetupPanel />}
				{connections.length > 0 && !hasData && <SyncingPanel syncing={syncing} />}
				{hasData ? (
					<DashboardGrid
						layout={layout}
						editing={editing}
						onChange={(next) => save.mutate(next)}
						data={{
							me,
							today,
							scores,
							days,
							workouts,
							nights,
							todayDay,
							night,
							nightScore: nightScores,
							todayScore,
						}}
					/>
				) : (
					<EmptyDashboard />
				)}
			</div>
		</PageLayout>
	);
}
