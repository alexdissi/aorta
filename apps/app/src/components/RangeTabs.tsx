import { Link } from "@tanstack/react-router";
import { RANGES, type RangeDays } from "#/features/insights/schemas/insights.schema";
import { m } from "#/paraglide/messages.js";

export function RangeTabs({ value }: { value: RangeDays }) {
	return (
		<div className="inline-flex rounded-lg border bg-card p-0.5" role="tablist">
			{RANGES.map((days) => (
				<Link
					key={days}
					to="."
					search={{ days }}
					role="tab"
					aria-selected={value === days}
					className="rounded-md px-3 py-1 text-muted-foreground text-sm tabular-nums outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-selected:bg-accent aria-selected:font-medium aria-selected:text-foreground"
				>
					{m.range_days({ days })}
				</Link>
			))}
		</div>
	);
}
