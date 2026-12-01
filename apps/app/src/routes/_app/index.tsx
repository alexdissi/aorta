import { createFileRoute } from "@tanstack/react-router";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { meQuery } from "#/features/auth/services/authQueries";
import {
	daysQuery,
	scoresQuery,
	sleepQuery,
	workoutsQuery,
} from "#/features/health/services/healthQueries";
import { stressDayQuery } from "#/features/stress/services/stressQueries";
import { TodayContent } from "#/features/today/components/TodayContent";
import { todayRanges } from "#/features/today/ranges";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/")({
	ssr: false,
	head: () => ({ meta: [{ title: m.today_meta() }] }),
	loader: async ({ context: { queryClient } }) => {
		const me = await queryClient.ensureQueryData(meQuery());
		const { trend, week } = todayRanges(me.timezone);
		await Promise.all([
			queryClient.ensureQueryData(healthProvidersQuery()),
			queryClient.ensureQueryData(scoresQuery(trend)),
			queryClient.ensureQueryData(daysQuery(trend)),
			queryClient.ensureQueryData(sleepQuery(trend)),
			queryClient.ensureQueryData(workoutsQuery(week)),
			queryClient.ensureQueryData(stressDayQuery()),
		]);
	},
	component: TodayContent,
});
