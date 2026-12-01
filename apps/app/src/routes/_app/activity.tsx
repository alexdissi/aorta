import { createFileRoute } from "@tanstack/react-router";
import { ActivityContent } from "#/features/activity/components/ActivityContent";
import { meQuery } from "#/features/auth/services/authQueries";
import { workoutsQuery } from "#/features/health/services/healthQueries";
import { rangeSearchSchema } from "#/features/insights/schemas/insights.schema";
import { activityInsightsQuery } from "#/features/insights/services/insightsQueries";
import { periodRange } from "#/features/workouts/utils/period";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/activity")({
	ssr: false,
	head: () => ({ meta: [{ title: m.activity_meta() }] }),
	validateSearch: rangeSearchSchema,
	loaderDeps: ({ search }) => ({ days: search.days ?? "14" }),
	loader: async ({ context, deps }) => {
		const me = await context.queryClient.ensureQueryData(meQuery());
		await Promise.all([
			context.queryClient.ensureQueryData(activityInsightsQuery(deps.days)),
			context.queryClient.ensureQueryData(workoutsQuery(periodRange(me.timezone, deps.days))),
		]);
	},
	component: ActivityContent,
});
