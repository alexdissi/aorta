import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { updateProfile } from "#/features/account/services/accountApi";
import { authKeys, meQuery } from "#/features/auth/services/authQueries";
import { browserTimeZone } from "#/utils/dates";

export function useTimezoneSync() {
	const qc = useQueryClient();
	const { data: me } = useSuspenseQuery(meQuery());
	const timeZone = browserTimeZone();

	useEffect(() => {
		if (!timeZone || me.timezone === timeZone) return;
		updateProfile({ timezone: timeZone })
			.then((user) => qc.setQueryData(authKeys.me(), user))
			.catch(() => undefined);
	}, [qc, me.timezone, timeZone]);
}
