import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { healthProvidersQuery } from "#/features/account/services/accountQueries";
import { healthKeys } from "#/features/health/services/healthQueries";

export function useSyncWatcher() {
	const qc = useQueryClient();
	const { data } = useQuery(healthProvidersQuery());
	const syncing = data?.some((p) => p.connection?.syncing) ?? false;
	const wasSyncing = useRef(syncing);

	useEffect(() => {
		if (wasSyncing.current && !syncing) void qc.invalidateQueries({ queryKey: healthKeys.all });
		wasSyncing.current = syncing;
	}, [qc, syncing]);
}
