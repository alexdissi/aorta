import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "#/components/ui/button";
import {
	revokeOtherSessionsMutation,
	revokeSessionMutation,
	sessionsQuery,
} from "#/features/account/services/accountQueries";
import { m } from "#/paraglide/messages.js";
import { deviceName, timeAgo } from "#/utils/format";
import { SettingsRow, SettingsSection } from "./SettingsSection";

export function SessionsSection() {
	const qc = useQueryClient();
	const { data: sessions } = useSuspenseQuery(sessionsQuery());
	const revoke = useMutation(revokeSessionMutation(qc));
	const revokeOthers = useMutation(revokeOtherSessionsMutation(qc));
	const others = sessions.filter((s) => !s.current).length;

	return (
		<SettingsSection title={m.devices_title()} description={m.devices_desc()}>
			{sessions.map((session) => (
				<SettingsRow
					key={session.id}
					title={
						<span className="flex items-center gap-2">
							{deviceName(session.user_agent)}
							{session.current && (
								<span className="rounded-md bg-mint px-1.5 py-0.5 font-normal text-[11px] text-mint-foreground">
									{m.this_device()}
								</span>
							)}
						</span>
					}
					detail={m.device_active({ time: timeAgo(session.last_seen_at), ip: session.ip_address })}
					action={
						!session.current && (
							<Button
								variant="ghost"
								size="sm"
								disabled={revoke.isPending}
								onClick={() => revoke.mutate(session.id)}
							>
								{m.disconnect()}
							</Button>
						)
					}
				/>
			))}
			{others > 0 && (
				<div className="px-4 py-3">
					<Button
						variant="outline"
						size="sm"
						loading={revokeOthers.isPending}
						onClick={() => revokeOthers.mutate()}
					>
						{m.sign_out_others()}
					</Button>
				</div>
			)}
		</SettingsSection>
	);
}
