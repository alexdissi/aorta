import type { ReactNode } from "react";

export function PageLayout({
	title,
	description,
	actions,
	children,
}: {
	title: string;
	description?: ReactNode;
	actions?: ReactNode;
	children: ReactNode;
}) {
	return (
		<main className="mx-auto w-full max-w-6xl px-4 pt-8 pb-20 sm:px-8 lg:pt-10">
			<header className="mb-8 flex flex-wrap items-end justify-between gap-4">
				<div>
					<h1 className="font-semibold text-[28px] leading-tight tracking-[-0.03em]">{title}</h1>
					{description && <p className="mt-1 text-muted-foreground text-sm">{description}</p>}
				</div>
				{actions}
			</header>
			<div>{children}</div>
		</main>
	);
}
