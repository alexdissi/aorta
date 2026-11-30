import type { ReactNode } from "react";
import { cn } from "#/lib/utils";

export function SettingsSection({
	title,
	description,
	children,
}: {
	title: string;
	description?: string;
	children: ReactNode;
}) {
	return (
		<section className="grid items-start gap-4 border-t py-8 first:border-t-0 first:pt-0 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
			<div>
				<h2 className="font-medium text-[15px]">{title}</h2>
				{description && (
					<p className="mt-1 text-pretty text-muted-foreground text-sm leading-relaxed">
						{description}
					</p>
				)}
			</div>
			<div className="divide-y overflow-hidden rounded-xl border bg-card">{children}</div>
		</section>
	);
}

export function SettingsRow({
	title,
	detail,
	action,
	className,
}: {
	title: ReactNode;
	detail?: ReactNode;
	action?: ReactNode;
	className?: string;
}) {
	return (
		<div className={cn("flex min-h-16 items-center gap-4 px-4 py-3", className)}>
			<div className="min-w-0 flex-1">
				<div className="truncate font-medium text-sm">{title}</div>
				{detail && (
					<div className="mt-0.5 truncate text-[13px] text-muted-foreground">{detail}</div>
				)}
			</div>
			{action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
		</div>
	);
}
