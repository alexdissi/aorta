import type { QueryClient } from "@tanstack/react-query";
import { authKeys } from "#/features/auth/services/authQueries";
import { toast } from "#/lib/toast";
import { updateGoals } from "./goalsApi";

export const updateGoalsMutation = (qc: QueryClient) => ({
	mutationFn: updateGoals,
	onSuccess: (user: Awaited<ReturnType<typeof updateGoals>>) => {
		qc.setQueryData(authKeys.me(), user);
	},
	onError: (err: Error) => toast.error(err.message),
});
