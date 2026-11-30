import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { authKeys } from "#/features/auth/services/authQueries";
import { toast } from "#/lib/toast";
import { m } from "#/paraglide/messages.js";
import {
	changePassword,
	deleteAccount,
	deletePasskey,
	disconnectHealth,
	getMethods,
	listHealthProviders,
	listPasskeys,
	listSessions,
	revokeOtherSessions,
	revokeSession,
	unlinkGoogle,
	updateProfile,
} from "./accountApi";

export const accountKeys = {
	all: ["account"] as const,
	methods: () => [...accountKeys.all, "methods"] as const,
	passkeys: () => [...accountKeys.all, "passkeys"] as const,
	sessions: () => [...accountKeys.all, "sessions"] as const,
	health: () => [...accountKeys.all, "health"] as const,
};

export const methodsQuery = () =>
	queryOptions({ queryKey: accountKeys.methods(), queryFn: getMethods });
export const passkeysQuery = () =>
	queryOptions({ queryKey: accountKeys.passkeys(), queryFn: listPasskeys });
export const sessionsQuery = () =>
	queryOptions({ queryKey: accountKeys.sessions(), queryFn: listSessions });
export const healthProvidersQuery = () =>
	queryOptions({
		queryKey: accountKeys.health(),
		queryFn: listHealthProviders,
		refetchInterval: (query) =>
			query.state.data?.some((p) => p.connection?.syncing) ? 3000 : false,
	});

const fail = (err: Error) => toast.error(err.message);
const refreshSignIn = (qc: QueryClient) => {
	void qc.invalidateQueries({ queryKey: accountKeys.methods() });
	void qc.invalidateQueries({ queryKey: accountKeys.passkeys() });
};

export const deletePasskeyMutation = (qc: QueryClient) => ({
	mutationFn: deletePasskey,
	onSuccess: () => {
		refreshSignIn(qc);
		toast.success(m.passkey_deleted());
	},
	onError: fail,
});

export const unlinkGoogleMutation = (qc: QueryClient) => ({
	mutationFn: unlinkGoogle,
	onSuccess: () => {
		refreshSignIn(qc);
		toast.success(m.google_unlinked_toast());
	},
	onError: fail,
});

export const changePasswordMutation = (qc: QueryClient) => ({
	mutationFn: changePassword,
	onSuccess: () => {
		refreshSignIn(qc);
		toast.success(m.password_saved());
	},
	onError: fail,
});

export const revokeSessionMutation = (qc: QueryClient) => ({
	mutationFn: revokeSession,
	onSuccess: () => qc.invalidateQueries({ queryKey: accountKeys.sessions() }),
	onError: fail,
});

export const revokeOtherSessionsMutation = (qc: QueryClient) => ({
	mutationFn: revokeOtherSessions,
	onSuccess: () => {
		void qc.invalidateQueries({ queryKey: accountKeys.sessions() });
		toast.success(m.others_signed_out());
	},
	onError: fail,
});

export const updateProfileMutation = (qc: QueryClient) => ({
	mutationFn: updateProfile,
	onSuccess: (user: Awaited<ReturnType<typeof updateProfile>>) => {
		qc.setQueryData(authKeys.me(), user);
		toast.success(m.profile_saved());
	},
	onError: fail,
});

export const disconnectHealthMutation = (qc: QueryClient) => ({
	mutationFn: disconnectHealth,
	onSuccess: () => {
		void qc.invalidateQueries({ queryKey: accountKeys.health() });
		qc.removeQueries({ queryKey: ["health"] });
		toast.success(m.health_disconnected());
	},
	onError: fail,
});

export const deleteAccountMutation = (qc: QueryClient) => ({
	mutationFn: deleteAccount,
	onSuccess: () => {
		qc.clear();
		window.location.assign("/app/auth/login");
	},
	onError: fail,
});
