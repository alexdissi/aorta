import type { QueryClient } from "@tanstack/react-query";
import { authKeys } from "#/features/auth/services/authQueries";
import { toast } from "#/lib/toast";
import { completeOnboarding } from "./onboardingApi";

export const completeOnboardingMutation = (qc: QueryClient) => ({
	mutationFn: completeOnboarding,
	onSuccess: (user: Awaited<ReturnType<typeof completeOnboarding>>) => {
		qc.setQueryData(authKeys.me(), user);
	},
	onError: (err: Error) => toast.error(err.message),
});
