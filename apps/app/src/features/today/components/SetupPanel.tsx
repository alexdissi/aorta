import { RiCheckLine, RiRocket2Line } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import { Panel } from "#/components/Panel";
import { Button } from "#/components/ui/button";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

export function SetupPanel() {
	const steps = [
		{ label: m.setup_account(), done: true },
		{ label: m.setup_profile(), done: true },
		{ label: m.setup_source(), done: false },
	];
	const done = steps.filter((s) => s.done).length;
	return (
		<Panel
			icon={RiRocket2Line}
			title={m.setup_title()}
			action={
				<span className="font-mono text-[11.5px] text-muted-foreground">
					{m.setup_progress({ done, total: steps.length })}
				</span>
			}
		>
			<ol className="grid divide-y md:grid-cols-[1fr_1fr_1.4fr] md:divide-x md:divide-y-0">
				{steps.map((step) => (
					<li key={step.label} className="flex items-center gap-3 px-4 py-3.5">
						<span
							className={cn(
								"grid size-5 shrink-0 place-items-center rounded-full border",
								step.done && "border-transparent bg-primary text-primary-foreground",
							)}
						>
							{step.done && <RiCheckLine className="size-3.5" />}
						</span>
						<span
							className={cn(
								"min-w-0 flex-1 text-sm",
								step.done && "text-muted-foreground line-through decoration-muted-foreground/40",
							)}
						>
							{step.label}
						</span>
						{!step.done && (
							<Button size="sm" render={<Link to="/sources" />}>
								{m.connect_source()}
							</Button>
						)}
					</li>
				))}
			</ol>
		</Panel>
	);
}
