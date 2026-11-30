import { type User, userSchema } from "#/features/auth/schemas/auth.schema";
import { apiPut } from "#/lib/api";

export type GoalsInput = {
	sleep_minutes: number;
	bedtime: string;
	steps: number;
	zone_minutes: number;
};

export function updateGoals(goals: GoalsInput): Promise<User> {
	return apiPut("/me/goals", { ...goals, bedtime: goals.bedtime || null }, userSchema);
}
