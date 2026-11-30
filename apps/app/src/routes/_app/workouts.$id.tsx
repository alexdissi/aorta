import { createFileRoute } from "@tanstack/react-router";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { WorkoutContent } from "#/features/workouts/components/WorkoutContent";
import { workoutQuery } from "#/features/workouts/services/workoutQueries";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/workouts/$id")({
	ssr: false,
	head: () => ({ meta: [{ title: m.workout_meta() }] }),
	loader: ({ context, params }) =>
		Promise.all([
			context.queryClient.ensureQueryData(workoutQuery(params.id)),
			context.queryClient.ensureQueryData(healthProvidersQuery()),
		]),
	component: WorkoutContent,
});
