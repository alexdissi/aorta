import type { ReactNode } from "react";

export const authLinkClass =
	"rounded-sm font-medium text-foreground underline decoration-foreground/25 underline-offset-4 outline-none transition-colors duration-150 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function AuthHeader({
	title,
	badge,
	children,
}: {
	title: ReactNode;
	badge?: string;
	children: ReactNode;
}) {
	return (
		<div className="text-center">
			{badge && (
				<span className="mb-5 inline-block rounded-md bg-mint px-2.5 py-1 font-mono text-[11.5px] text-mint-foreground">
					{badge}
				</span>
			)}
			<h1 className="text-balance font-semibold text-[40px] leading-[1.02] tracking-[-0.035em] sm:text-[48px]">
				{title}
			</h1>
			<p className="mx-auto mt-4 max-w-[34ch] text-pretty text-[15px] text-muted-foreground leading-relaxed">
				{children}
			</p>
		</div>
	);
}

export function OrDivider({ label }: { label: string }) {
	return (
		<div className="flex items-center gap-3 text-[13px] text-muted-foreground" aria-hidden="true">
			<div className="h-px flex-1 bg-border" />
			{label}
			<div className="h-px flex-1 bg-border" />
		</div>
	);
}
