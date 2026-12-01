import type { QueryClient } from "@tanstack/react-query";
import type { User } from "#/features/auth/schemas/auth.schema";
import { authKeys } from "#/features/auth/services/authQueries";
import { toast } from "#/lib/toast";
import { saveDashboard, type WidgetPlacement } from "./dashboardApi";

export const saveDashboardMutation = (qc: QueryClient) => ({
	mutationFn: saveDashboard,
	onMutate: (widgets: WidgetPlacement[]) => {
		qc.setQueryData<User>(authKeys.me(), (me) => (me ? { ...me, dashboard: widgets } : me));
	},
	onSuccess: (user: User) => {
		qc.setQueryData(authKeys.me(), user);
	},
	onError: (err: Error) => {
		toast.error(err.message);
		void qc.invalidateQueries({ queryKey: authKeys.me() });
	},
});
