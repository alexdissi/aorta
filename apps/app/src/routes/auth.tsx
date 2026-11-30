import { createFileRoute, Outlet } from "@tanstack/react-router";
import { LanguageSwitch } from "#/components/LanguageSwitch";
import { LogoMark } from "#/components/Logo";
import { AuthShowcase } from "#/features/auth/components/AuthShowcase";
import { requireGuest } from "#/guards/auth";

export const Route = createFileRoute("/auth")({
	ssr: false,
	beforeLoad: ({ context }) => requireGuest(context.queryClient),
	component: AuthLayout,
});

function AuthLayout() {
	return (
		<div className="grid min-h-svh bg-background lg:grid-cols-2">
			<div className="flex flex-col px-5 py-5 sm:px-8">
				<header className="flex justify-end">
					<LanguageSwitch />
				</header>
				<main className="flex flex-1 flex-col items-center justify-center">
					<div className="w-full max-w-[380px]">
						<a
							href="/"
							aria-label="Aorta"
							className="mx-auto mb-8 block w-fit rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
						>
							<LogoMark className="size-11 rounded-xl" />
						</a>
						<Outlet />
					</div>
				</main>
			</div>
			<aside className="sticky top-0 hidden h-svh p-6 lg:block">
				<AuthShowcase />
			</aside>
		</div>
	);
}
