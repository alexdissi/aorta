import { useForm } from "@tanstack/react-form";
import type { User } from "#/features/auth/schemas/auth.schema";
import { STARTER_WIDGETS } from "#/features/dashboard/widgets";
import type { OnboardingValues } from "#/features/onboarding/schemas/onboarding.schema";

export function useOnboardingForm(user: User, onSubmit: (values: OnboardingValues) => void) {
	const defaultValues: OnboardingValues = {
		display_name: user.display_name,
		birth_date: user.birth_date ?? "",
		sex: user.sex,
		goals: {
			sleep_minutes: user.goals.sleep_minutes,
			bedtime: user.goals.bedtime ?? "",
			steps: user.goals.steps,
			zone_minutes: user.goals.zone_minutes,
		},
		widgets: user.dashboard?.map((w) => w.kind) ?? STARTER_WIDGETS,
	};
	return useForm({ defaultValues, onSubmit: ({ value }) => onSubmit(value) });
}

export type OnboardingForm = ReturnType<typeof useOnboardingForm>;
