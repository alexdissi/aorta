import { createFileRoute } from "@tanstack/react-router";
import { StressContent } from "#/features/stress/components/StressContent";
import { stressSearchSchema } from "#/features/stress/schemas/stress.schema";
import { stressDayQuery, stressTrendQuery } from "#/features/stress/services/stressQueries";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/stress")({
	ssr: false,
	head: () => ({ meta: [{ title: m.stress_meta() }] }),
	validateSearch: stressSearchSchema,
	loaderDeps: ({ search }) => ({ days: search.days ?? "14" }),
	loader: ({ context, deps }) =>
		Promise.all([
			context.queryClient.ensureQueryData(stressDayQuery()),
			context.queryClient.ensureQueryData(stressTrendQuery(deps.days)),
		]),
	component: StressContent,
});
