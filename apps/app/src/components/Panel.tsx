import type { ComponentType, ReactNode } from "react";
import { cn } from "#/lib/utils";

export function Panel({
	icon: Icon,
	title,
	action,
	className,
	children,
}: {
	icon?: ComponentType<{ className?: string }>;
	title: string;
	action?: ReactNode;
	className?: string;
	children: ReactNode;
}) {
	return (
		<section className={cn("flex flex-col rounded-2xl bg-muted p-1", className)}>
			<header className="flex h-11 items-center gap-2 px-3">
				{Icon && <Icon className="size-4 text-muted-foreground" />}
				<h2 className="font-medium text-sm">{title}</h2>
				{action && <div className="ml-auto">{action}</div>}
			</header>
			<div className="flex-1 rounded-xl border bg-card shadow-xs/5">{children}</div>
		</section>
	);
}
