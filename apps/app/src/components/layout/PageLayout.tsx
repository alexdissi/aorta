import type { ReactNode } from "react";

export function PageLayout({
	title,
	description,
	actions,
	back,
	icon,
	children,
}: {
	title: string;
	description?: ReactNode;
	actions?: ReactNode;
	back?: ReactNode;
	icon?: ReactNode;
	children: ReactNode;
}) {
	return (
		<main className="mx-auto w-full max-w-page px-4 pt-8 pb-20 sm:px-8 lg:px-12 lg:pt-12 xl:px-16">
			{back && <div className="mb-3">{back}</div>}
			<header className="mb-8 flex flex-wrap items-end justify-between gap-4">
				<div>
					<h1 className="flex items-center gap-2.5 font-semibold text-title leading-tight tracking-[-0.03em]">
						{icon}
						{title}
					</h1>
					{description && <p className="mt-1 text-muted-foreground text-sm">{description}</p>}
				</div>
				{actions}
			</header>
			<div>{children}</div>
		</main>
	);
}
