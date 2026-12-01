import { RiArrowRightUpLine, RiCheckLine, RiFileCopyLine } from "@remixicon/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages.js";
import { timeAgo } from "#/utils/format";
import {
	AI_CLIENTS,
	type AiClientKey,
	CHATGPT_CONNECTORS_URL,
	claudeAddUrl,
} from "../constants/clients";
import type { AiConnection } from "../schemas/ai.schema";
import { disconnectAiMutation } from "../services/aiQueries";

async function copyText(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}

export function ClientLogo({ src }: { src: string }) {
	return (
		<img
			src={src}
			alt=""
			className="size-10 shrink-0 rounded-xl ring-1 ring-black/8 dark:ring-white/10"
		/>
	);
}

export function ClientRow({
	client,
	serverUrl,
	connections,
}: {
	client: AiClientKey;
	serverUrl: string;
	connections: AiConnection[];
}) {
	const meta = AI_CLIENTS[client];
	const qc = useQueryClient();
	const disconnect = useMutation(disconnectAiMutation(qc));
	const [open, setOpen] = useState(false);
	const [copied, setCopied] = useState(false);
	const connected = connections.length > 0;
	const lastUsed = connections
		.map((c) => c.last_used_at)
		.filter((v): v is string => v != null)
		.sort()
		.at(-1);

	const connect = async () => {
		setOpen(true);
		if (client === "chatgpt") {
			setCopied(await copyText(serverUrl));
			window.open(CHATGPT_CONNECTORS_URL, "_blank", "noopener");
		}
	};

	return (
		<li>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-3 px-5 py-4">
				<ClientLogo src={meta.logo} />
				<div className="min-w-0 flex-1">
					<p className="flex items-center gap-2 font-medium text-sm">
						{meta.name}
						{connected && (
							<span className="inline-flex items-center gap-1 rounded-md bg-mint px-1.5 py-0.5 font-normal text-[11px] text-mint-foreground">
								<span className="size-1.5 rounded-full bg-current" />
								{m.connected()}
							</span>
						)}
					</p>
					<p className="truncate text-muted-foreground text-xs">
						{connected
							? lastUsed
								? m.ai_used_ago({ ago: timeAgo(lastUsed) })
								: m.ai_never_used()
							: m.ai_by({ vendor: meta.vendor })}
					</p>
				</div>
				{connected ? (
					<div className="flex items-center gap-1.5 max-sm:w-full max-sm:justify-end">
						<Button
							variant="ghost"
							size="sm"
							disabled={disconnect.isPending}
							onClick={() => {
								for (const c of connections) disconnect.mutate(c.id);
							}}
						>
							{m.disconnect()}
						</Button>
						<Button
							variant="outline"
							size="sm"
							render={<a href={meta.open} target="_blank" rel="noopener noreferrer" />}
						>
							{m.ai_open({ name: meta.name })}
							<RiArrowRightUpLine />
						</Button>
					</div>
				) : client === "claude" ? (
					<Button
						size="sm"
						onClick={connect}
						render={<a href={claudeAddUrl(serverUrl)} target="_blank" rel="noopener noreferrer" />}
					>
						{m.ai_connect()}
						<RiArrowRightUpLine />
					</Button>
				) : (
					<Button size="sm" onClick={connect}>
						{m.ai_connect()}
						<RiArrowRightUpLine />
					</Button>
				)}
			</div>
			{open && !connected && (
				<div className="mx-5 mb-4 rounded-xl border bg-muted/40 p-4">
					<p className="mb-3 font-medium text-sm">{m.ai_finish_in({ name: meta.name })}</p>
					<ol className="space-y-2 text-sm">
						{meta.steps().map((step, i) => (
							<li key={step} className="flex gap-3">
								<span className="grid size-5 shrink-0 place-items-center rounded-full bg-background font-medium text-[11px] tabular-nums">
									{i + 1}
								</span>
								<span className="text-pretty text-muted-foreground">{step}</span>
							</li>
						))}
					</ol>
					{client === "chatgpt" && (
						<button
							type="button"
							onClick={async () => setCopied(await copyText(serverUrl))}
							className="mt-3 flex w-full items-center gap-2 rounded-lg border bg-background px-3 py-2 text-left"
						>
							<code className="min-w-0 flex-1 truncate font-mono text-xs">{serverUrl}</code>
							<span className="flex items-center gap-1 text-muted-foreground text-xs">
								{copied ? (
									<RiCheckLine className="size-3.5" />
								) : (
									<RiFileCopyLine className="size-3.5" />
								)}
								{copied ? m.copied() : m.copy()}
							</span>
						</button>
					)}
				</div>
			)}
		</li>
	);
}
