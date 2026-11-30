import { RiLoader4Line } from "@remixicon/react";
import { m } from "#/paraglide/messages.js";

export function SyncingPanel({ syncing }: { syncing: boolean }) {
	return (
		<div className="flex items-center gap-3 rounded-2xl border bg-card px-5 py-4 text-sm">
			{syncing && <RiLoader4Line className="size-4 animate-spin text-muted-foreground" />}
			<div>
				<p className="font-medium">{syncing ? m.first_sync_title() : m.no_data_title()}</p>
				<p className="mt-0.5 text-muted-foreground">
					{syncing ? m.first_sync_body() : m.no_data_body()}
				</p>
			</div>
		</div>
	);
}
