import {
	type ComponentType,
	createContext,
	type HTMLAttributes,
	type ReactNode,
	useContext,
} from "react";
import { cn } from "#/lib/utils";

export type PanelChrome = {
	controls: ReactNode;
	handle: HTMLAttributes<HTMLElement>;
	editing: boolean;
};

export const PanelChromeContext = createContext<PanelChrome | null>(null);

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
	const chrome = useContext(PanelChromeContext);
	const editing = chrome?.editing ?? false;
	const header = editing ? chrome?.controls : action;
	return (
		<section className={cn("flex h-full flex-col rounded-2xl bg-muted p-1", className)}>
			<header
				{...(editing ? chrome?.handle : {})}
				className={cn(
					"flex h-11 items-center gap-2 px-3",
					editing && "cursor-grab touch-none active:cursor-grabbing",
				)}
			>
				{Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
				<h2 className="truncate font-medium text-sm">{title}</h2>
				{header && <div className="ml-auto flex shrink-0 items-center gap-1">{header}</div>}
			</header>
			<div
				className={cn(
					"min-h-0 flex-1 rounded-xl border bg-card shadow-xs/5",
					chrome && "overflow-hidden",
					editing && "pointer-events-none select-none",
				)}
			>
				{children}
			</div>
		</section>
	);
}
