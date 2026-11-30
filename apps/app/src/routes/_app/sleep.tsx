import { createFileRoute } from "@tanstack/react-router";
import { rangeSearchSchema } from "#/features/insights/schemas/insights.schema";
import { sleepInsightsQuery } from "#/features/insights/services/insightsQueries";
import { SleepContent } from "#/features/sleep/components/SleepContent";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/sleep")({
	ssr: false,
	head: () => ({ meta: [{ title: m.sleep_meta() }] }),
	validateSearch: rangeSearchSchema,
	loaderDeps: ({ search }) => ({ days: search.days ?? "14" }),
	loader: ({ context, deps }) => context.queryClient.ensureQueryData(sleepInsightsQuery(deps.days)),
	component: SleepContent,
});
