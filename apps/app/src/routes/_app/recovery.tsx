import { createFileRoute } from "@tanstack/react-router";
import { rangeSearchSchema } from "#/features/insights/schemas/insights.schema";
import { recoveryInsightsQuery } from "#/features/insights/services/insightsQueries";
import { RecoveryContent } from "#/features/recovery/components/RecoveryContent";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/recovery")({
	ssr: false,
	head: () => ({ meta: [{ title: m.recovery_meta() }] }),
	validateSearch: rangeSearchSchema,
	loaderDeps: ({ search }) => ({ days: search.days ?? "30" }),
	loader: ({ context, deps }) =>
		context.queryClient.ensureQueryData(recoveryInsightsQuery(deps.days)),
	component: RecoveryContent,
});
