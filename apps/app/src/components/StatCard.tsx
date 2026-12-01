import type { ReactNode } from "react";

export function StatCard({
	label,
	value,
	detail,
	hint,
}: {
	label: string;
	value: ReactNode;
	detail?: ReactNode;
	hint?: string;
}) {
	return (
		<div className="rounded-2xl border bg-card px-5 py-4 shadow-xs/5">
			<p className="text-muted-foreground text-sm">{label}</p>
			<p className="mt-2 font-light text-display-sm tabular-nums leading-none tracking-[-0.03em]">
				{value}
			</p>
			{detail && <p className="mt-2 text-muted-foreground text-xs">{detail}</p>}
			{hint && <p className="mt-1 text-2xs text-muted-foreground/70 leading-snug">{hint}</p>}
		</div>
	);
}

export function StatRow({ children }: { children: ReactNode }) {
	return <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{children}</div>;
}
