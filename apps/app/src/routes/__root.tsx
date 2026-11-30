import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Scripts } from "@tanstack/react-router";
import appCss from "#/assets/styles.css?url";
import { getLocale } from "#/paraglide/runtime.js";
import { AppProviders } from "#/providers/AppProviders";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title: "Aorta" },
			{ name: "robots", content: "noindex, nofollow" },
			{ name: "color-scheme", content: "light dark" },
		],
		links: [
			{ rel: "stylesheet", href: appCss },
			{ rel: "icon", href: "/app/favicon.svg", type: "image/svg+xml" },
			{ rel: "apple-touch-icon", href: "/app/apple-touch-icon.png" },
		],
		scripts: [
			{
				children:
					'var m=localStorage.getItem("pulse-theme");document.documentElement.classList.toggle("dark",m==="dark"||(m!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))',
			},
		],
	}),
	shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang={getLocale()} suppressHydrationWarning>
			<head>
				<HeadContent />
			</head>
			<body>
				<AppProviders>{children}</AppProviders>
				<Scripts />
			</body>
		</html>
	);
}
