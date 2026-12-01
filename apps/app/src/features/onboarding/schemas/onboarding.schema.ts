import { z } from "zod/mini";
import { m } from "#/paraglide/messages.js";

export type Sex = "female" | "male";

export type OnboardingValues = {
	display_name: string;
	birth_date: string;
	sex: Sex | null;
	goals: { sleep_minutes: number; bedtime: string; steps: number; zone_minutes: number };
	widgets: string[];
};

export const widgetsField = z
	.array(z.string())
	.check(z.minLength(1, { error: () => m.err_widgets() }));

export const MIN_AGE = 13;

export function latestBirthDate(): string {
	const date = new Date();
	date.setFullYear(date.getFullYear() - MIN_AGE);
	return date.toISOString().slice(0, 10);
}

export const displayNameField = z.string().check(
	z.refine((value) => value.trim().length > 0, { error: () => m.err_name_required() }),
	z.maxLength(100, { error: () => m.err_name_max() }),
);

export const birthDateField = z.string().check(
	z.refine(
		(value) =>
			/^\d{4}-\d{2}-\d{2}$/.test(value) && value >= "1900-01-01" && value <= latestBirthDate(),
		{
			error: () => m.err_birth(),
		},
	),
);
