import { Link } from "@tanstack/react-router";
import { Wordmark } from "#/components/Logo";
import { AccountMenu } from "./AccountMenu";
import { SidebarNav } from "./SidebarNav";
import { SourceStatusCard } from "./SourceStatusCard";

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
	return (
		<div className="relative isolate flex h-full flex-col overflow-hidden bg-sidebar">
			<div className="sidebar-glow" aria-hidden="true" />
			<div className="flex h-14 shrink-0 items-center px-4">
				<Link
					to="/"
					onClick={onNavigate}
					className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
				>
					<Wordmark />
				</Link>
			</div>
			<div className="min-h-0 flex-1 overflow-y-auto px-2 pt-2 pb-4">
				<SidebarNav onNavigate={onNavigate} />
			</div>
			<div className="flex flex-col gap-2 p-2">
				<SourceStatusCard />
				<AccountMenu />
			</div>
		</div>
	);
}

export function AppSidebar() {
	return (
		<aside className="sticky top-0 hidden h-svh w-64 shrink-0 border-r lg:block">
			<SidebarContent />
		</aside>
	);
}
