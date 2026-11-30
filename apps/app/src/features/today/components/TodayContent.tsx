import { RiHeartPulseLine, RiMoonClearLine, RiRunLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PageLayout } from "#/components/layout/PageLayout";
import { Panel } from "#/components/Panel";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { meQuery } from "#/features/auth/services/authQueries";
import {
	daysQuery,
	scoresQuery,
	sleepQuery,
	workoutsQuery,
} from "#/features/health/services/healthQueries";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { todayRanges } from "../ranges";
import { EffortPanel } from "./EffortPanel";
import { EmptyMetric } from "./EmptyMetric";
import { GoalsPanel } from "./GoalsPanel";
import { ProgressPanel } from "./ProgressPanel";
import { RecoveryPanel } from "./RecoveryPanel";
import { SetupPanel } from "./SetupPanel";
import { SleepPanel } from "./SleepPanel";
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

	return (
		<PageLayout title={m.nav_today()} description={date}>
			<div className="space-y-4">
				{connections.length === 0 && <SetupPanel />}
				{connections.length > 0 && !hasData && <SyncingPanel syncing={syncing} />}
				{hasData ? (
					<>
						<div className="grid gap-4 lg:grid-cols-3">
							<RecoveryPanel scores={scores} today={today} />
							<ProgressPanel
								today={todayDay}
								night={night?.wake_day === today ? night : undefined}
							/>
						</div>
						<div className="grid items-stretch gap-4 md:grid-cols-2">
							<SleepPanel
								night={night}
								score={nightScores?.sleep ?? null}
								parts={nightScores?.sleep_parts ?? null}
								goal={me.goals.sleep_minutes}
								timeZone={me.timezone}
							/>
							<EffortPanel
								today={todayDay}
								score={todayScore?.effort ?? null}
								workout={workouts[0]}
							/>
						</div>
					</>
				) : (
					<EmptyDashboard />
				)}
			</div>
		</PageLayout>
	);
}
