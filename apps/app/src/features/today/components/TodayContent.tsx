import { RiHeartPulseLine, RiMoonClearLine, RiRunLine } from "@remixicon/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PageLayout } from "#/components/layout/PageLayout";
import { Panel } from "#/components/Panel";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { m } from "#/paraglide/messages.js";
import { getLocale } from "#/paraglide/runtime.js";
import { EmptyMetric } from "./EmptyMetric";
import { GoalsPanel } from "./GoalsPanel";
import { SetupPanel } from "./SetupPanel";

export function TodayContent() {
	const { data: providers } = useSuspenseQuery(healthProvidersQuery());
	const hasSource = providers.some((p) => p.connection);
	const date = new Intl.DateTimeFormat(getLocale(), {
		weekday: "long",
		day: "numeric",
		month: "long",
	}).format(new Date());

	return (
		<PageLayout title={m.nav_today()} description={date}>
			<div className="space-y-4">
				{!hasSource && <SetupPanel />}
				<div className="grid gap-4 lg:grid-cols-3">
					<Panel icon={RiHeartPulseLine} title={m.metric_recovery()} className="lg:col-span-2">
						<EmptyMetric description={m.metric_recovery_desc()} tall />
					</Panel>
					<GoalsPanel />
				</div>
				<div className="grid gap-4 md:grid-cols-2">
					<Panel icon={RiMoonClearLine} title={m.metric_sleep()}>
						<EmptyMetric description={m.metric_sleep_desc()} />
					</Panel>
					<Panel icon={RiRunLine} title={m.metric_effort()}>
						<EmptyMetric description={m.metric_effort_desc()} />
					</Panel>
				</div>
			</div>
		</PageLayout>
	);
}
