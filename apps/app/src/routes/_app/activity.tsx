import { createFileRoute } from "@tanstack/react-router";
import { ActivityContent } from "#/features/activity/components/ActivityContent";
import { rangeSearchSchema } from "#/features/insights/schemas/insights.schema";
import { activityInsightsQuery } from "#/features/insights/services/insightsQueries";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/activity")({
	ssr: false,
	head: () => ({ meta: [{ title: m.activity_meta() }] }),
	validateSearch: rangeSearchSchema,
	loaderDeps: ({ search }) => ({ days: search.days ?? "14" }),
	loader: ({ context, deps }) =>
		context.queryClient.ensureQueryData(activityInsightsQuery(deps.days)),
	component: ActivityContent,
});
