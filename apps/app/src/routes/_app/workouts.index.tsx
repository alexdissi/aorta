import { createFileRoute } from "@tanstack/react-router";
import { meQuery } from "#/features/auth/services/authQueries";
import { workoutsQuery } from "#/features/health/services/healthQueries";
import { WorkoutsContent } from "#/features/workouts/components/WorkoutsContent";
import { workoutsSearchSchema } from "#/features/workouts/schemas/list.schema";
import { periodRange } from "#/features/workouts/utils/period";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/workouts/")({
	ssr: false,
	head: () => ({ meta: [{ title: m.workouts_meta() }] }),
	validateSearch: workoutsSearchSchema,
	loaderDeps: ({ search }) => ({ period: search.period ?? "90" }),
	loader: async ({ context, deps }) => {
		const me = await context.queryClient.ensureQueryData(meQuery());
		await context.queryClient.ensureQueryData(workoutsQuery(periodRange(me.timezone, deps.period)));
	},
	component: WorkoutsContent,
});
