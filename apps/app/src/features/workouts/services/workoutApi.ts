import { apiGet } from "#/lib/api";
import { type WorkoutDetail, workoutDetailSchema } from "../schemas/workout.schema";

export function getWorkout(id: string): Promise<WorkoutDetail> {
	return apiGet(`/health/workouts/${encodeURIComponent(id)}`, workoutDetailSchema);
}
