import type { ReactNode } from "react";

export function ChartTip({
	left,
	top,
	children,
}: {
	left: number;
	top: number;
	children: ReactNode;
}) {
	const shift = left < 15 ? "0%" : left > 85 ? "-100%" : "-50%";
	return (
		<div
			role="tooltip"
			className="pointer-events-none absolute z-10 min-w-40 whitespace-nowrap rounded-lg border bg-popover px-3 py-2 text-popover-foreground text-xs shadow-lg/10"
			style={{
				left: `${left}%`,
				top: `${top}%`,
				transform: `translate(${shift}, calc(-100% - 10px))`,
			}}
		>
			{children}
		</div>
	);
}

export function TipTitle({ children }: { children: ReactNode }) {
	return <p className="mb-1 font-medium text-[12px]">{children}</p>;
}

export function TipRow({
	label,
	value,
	color,
}: {
	label: string;
	value: ReactNode;
	color?: string;
}) {
	return (
		<p className="flex items-center justify-between gap-4 text-muted-foreground leading-5">
			<span className="flex items-center gap-1.5">
				{color && <span className="size-2 rounded-full" style={{ background: color }} />}
				{label}
			</span>
			<span className="font-medium text-foreground tabular-nums">{value}</span>
		</p>
	);
}
