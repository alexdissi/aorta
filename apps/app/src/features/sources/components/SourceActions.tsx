import { RiRefreshLine } from "@remixicon/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogPopup,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import type { HealthProvider } from "#/features/account/schemas/account.schema";
import { healthConnectUrl } from "#/features/account/services/accountApi";
import { disconnectHealthMutation } from "#/features/account/services/accountQueries";
import { syncSourceMutation } from "#/features/health/services/healthQueries";
import { m } from "#/paraglide/messages.js";

export function SourceActions({ provider }: { provider: HealthProvider }) {
	const qc = useQueryClient();
	const disconnect = useMutation(disconnectHealthMutation(qc));
	const sync = useMutation(syncSourceMutation(qc));
	const connection = provider.connection;

	if (!connection) {
		return (
			<Button size="sm" render={<a href={healthConnectUrl(provider.id)} />}>
				{m.connect()}
			</Button>
		);
	}

	return (
		<div className="flex items-center gap-2">
			{connection.status === "reauth_required" ? (
				<Button size="sm" render={<a href={healthConnectUrl(provider.id)} />}>
					{m.reconnect()}
				</Button>
			) : (
				<Button
					variant="ghost"
					size="sm"
					disabled={connection.syncing || sync.isPending}
					onClick={() => sync.mutate(connection.id)}
				>
					<RiRefreshLine className={connection.syncing ? "animate-spin" : undefined} />
					{connection.syncing ? m.syncing() : m.sync_now()}
				</Button>
			)}
			<Dialog>
				<DialogTrigger render={<Button variant="outline" size="sm" />}>
					{m.disconnect()}
				</DialogTrigger>
				<DialogPopup className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>{m.disconnect_title({ name: provider.name })}</DialogTitle>
						<DialogDescription>{m.disconnect_body()}</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<DialogClose render={<Button variant="ghost" />}>{m.cancel()}</DialogClose>
						<Button
							variant="destructive"
							loading={disconnect.isPending}
							onClick={() => disconnect.mutate(connection.id)}
						>
							{m.disconnect_confirm()}
						</Button>
					</DialogFooter>
				</DialogPopup>
			</Dialog>
		</div>
	);
}

export function sourceStatus(provider: HealthProvider, ago: (iso: string) => string): string {
	const c = provider.connection;
	if (!c) return m.not_connected();
	if (c.status === "reauth_required") return m.status_reauth();
	if (c.syncing) return c.backfilled ? m.syncing() : m.first_sync_title();
	if (c.last_error) return m.status_failed();
	if (c.last_synced_at) return m.card_synced({ time: ago(c.last_synced_at) });
	return m.today_first_sync();
}
