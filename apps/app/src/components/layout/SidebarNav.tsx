import {
	RiExternalLinkLine,
	RiFlag2Line,
	RiFootprintLine,
	RiHeartPulseLine,
	RiHomeSmile2Line,
	RiMoonClearLine,
	RiPlug2Line,
	RiPulseLine,
	RiRunLine,
	RiSettings3Line,
	RiSparkling2Line,
	RiTimerFlashLine,
} from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import type { ComponentType } from "react";
import { m } from "#/paraglide/messages.js";

type Icon = ComponentType<{ className?: string }>;
type Item =
	| {
			kind: "link";
			to:
				| "/"
				| "/sleep"
				| "/recovery"
				| "/stress"
				| "/activity"
				| "/workouts"
				| "/sources"
				| "/goals"
				| "/ai"
				| "/settings";
			label: () => string;
			icon: Icon;
	  }
	| { kind: "soon"; label: () => string; icon: Icon }
	| { kind: "external"; href: string; label: () => string; icon: Icon };

const GROUPS: { label: () => string; items: Item[] }[] = [
	{
		label: m.nav_health,
		items: [
			{ kind: "link", to: "/", label: m.nav_today, icon: RiHomeSmile2Line },
			{ kind: "link", to: "/sleep", label: m.nav_sleep, icon: RiMoonClearLine },
			{ kind: "link", to: "/recovery", label: m.nav_recovery, icon: RiHeartPulseLine },
			{ kind: "link", to: "/stress", label: m.stress_title, icon: RiPulseLine },
			{ kind: "link", to: "/activity", label: m.nav_activity, icon: RiFootprintLine },
			{ kind: "link", to: "/workouts", label: m.nav_workouts, icon: RiRunLine },
			{ kind: "soon", label: m.nav_longevity, icon: RiTimerFlashLine },
		],
	},
	{
		label: m.nav_data,
		items: [
			{ kind: "link", to: "/sources", label: m.nav_sources, icon: RiPlug2Line },
			{ kind: "link", to: "/goals", label: m.nav_goals, icon: RiFlag2Line },
			{ kind: "link", to: "/ai", label: m.nav_ai, icon: RiSparkling2Line },
		],
	},
	{
		label: m.nav_account,
		items: [{ kind: "link", to: "/settings", label: m.nav_settings, icon: RiSettings3Line }],
	},
	{
		label: m.nav_help,
		items: [
			{ kind: "external", href: "/privacy", label: m.nav_privacy, icon: RiExternalLinkLine },
			{ kind: "external", href: "/terms", label: m.nav_terms, icon: RiExternalLinkLine },
		],
	},
];

const itemClass =
	"flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
	return (
		<nav className="space-y-6">
			{GROUPS.map((group) => (
				<div key={group.label()}>
					<p className="px-2.5 pb-1.5 text-xs text-muted-foreground">{group.label()}</p>
					<ul className="space-y-0.5">
						{group.items.map((item) => (
							<li key={item.label()}>
								{item.kind === "link" && (
									<Link
										to={item.to}
										onClick={onNavigate}
										activeOptions={{ exact: item.to === "/", includeSearch: false }}
										className={`${itemClass} text-foreground/80 hover:bg-accent hover:text-foreground data-[status=active]:bg-accent data-[status=active]:font-medium data-[status=active]:text-foreground`}
									>
										<item.icon className="size-4 shrink-0 text-muted-foreground" />
										{item.label()}
									</Link>
								)}
								{item.kind === "soon" && (
									<span className={`${itemClass} cursor-default text-muted-foreground`}>
										<item.icon className="size-4 shrink-0" />
										{item.label()}
										<span className="ml-auto font-mono text-2xs text-muted-foreground/80">
											{m.soon()}
										</span>
									</span>
								)}
								{item.kind === "external" && (
									<a
										href={item.href}
										target="_blank"
										rel="noreferrer"
										className={`${itemClass} text-foreground/80 hover:bg-accent hover:text-foreground`}
									>
										{item.label()}
										<item.icon className="ml-auto size-3.5 text-muted-foreground" />
									</a>
								)}
							</li>
						))}
					</ul>
				</div>
			))}
		</nav>
	);
}
