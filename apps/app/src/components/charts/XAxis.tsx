import { xLabels } from "./axis";

export function XAxis({ dates, gap }: { dates: string[]; gap: string }) {
	const labels = xLabels(dates);
	const twoLines = labels.some((l) => l?.bottom);
	const shown = labels.map((_, i) => i).filter((i) => labels[i]);
	const sparse = new Set(shown.filter((_, k) => (shown.length - 1 - k) % 2 === 1));
	return (
		<div
			className={`mt-2 mb-3 flex ${gap} ${twoLines ? "h-7" : "h-4"} text-[11px] text-muted-foreground tabular-nums`}
		>
			{dates.map((d, i) => (
				<span key={d} className="relative flex-1 text-center leading-tight">
					{labels[i] && (
						<span
							className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap ${sparse.has(i) && dates.length > 7 ? "max-sm:hidden" : ""}`}
						>
							{labels[i].top}
							{labels[i].bottom && (
								<span className="block font-medium text-foreground/80">{labels[i].bottom}</span>
							)}
						</span>
					)}
				</span>
			))}
		</div>
	);
}
