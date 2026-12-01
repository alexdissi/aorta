import { type User, userSchema } from "#/features/auth/schemas/auth.schema";
import { apiPut } from "#/lib/api";
import type { WidgetSize } from "../size";

export type WidgetPlacement = { kind: string; size: WidgetSize };

export function saveDashboard(widgets: WidgetPlacement[]): Promise<User> {
	return apiPut("/me/dashboard", { widgets }, userSchema);
}
