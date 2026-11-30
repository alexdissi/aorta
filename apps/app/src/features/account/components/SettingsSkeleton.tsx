import { PageLayout } from "#/components/layout/PageLayout";
import { Skeleton } from "#/components/ui/skeleton";
import { m } from "#/paraglide/messages.js";

const SECTIONS = [
	{ id: "profile", rows: ["name", "email"] },
	{ id: "sign-in", rows: ["password", "google", "passkey"] },
	{ id: "devices", rows: ["current", "other"] },
];

export function SettingsSkeleton() {
	return (
		<PageLayout title={m.nav_settings()}>
			{SECTIONS.map((section) => (
				<div
					key={section.id}
					className="grid items-start gap-4 border-t py-8 first:border-t-0 first:pt-0 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10"
				>
					<div className="space-y-2">
						<Skeleton className="h-4 w-24" />
						<Skeleton className="h-3 w-40" />
					</div>
					<div className="divide-y rounded-xl border">
						{section.rows.map((row) => (
							<div key={row} className="flex h-16 items-center gap-4 px-4">
								<div className="flex-1 space-y-2">
									<Skeleton className="h-3.5 w-32" />
									<Skeleton className="h-3 w-48" />
								</div>
								<Skeleton className="h-7 w-20" />
							</div>
						))}
					</div>
				</div>
			))}
		</PageLayout>
	);
}
