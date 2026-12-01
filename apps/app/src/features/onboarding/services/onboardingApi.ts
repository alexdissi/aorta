import { type User, userSchema } from "#/features/auth/schemas/auth.schema";
import { composeLayout } from "#/features/dashboard/compose";
import type { OnboardingValues } from "#/features/onboarding/schemas/onboarding.schema";
import { apiPut } from "#/lib/api";

export function completeOnboarding(values: OnboardingValues): Promise<User> {
	return apiPut(
		"/me/onboarding",
		{
			display_name: values.display_name.trim(),
			birth_date: values.birth_date,
			sex: values.sex,
			goals: { ...values.goals, bedtime: values.goals.bedtime || null },
			dashboard: composeLayout(values.widgets),
		},
		userSchema,
	);
}
