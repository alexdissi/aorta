import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	base: "/app/",
	resolve: { tsconfigPaths: true },
	server: {
		port: 5180,
		strictPort: true,
		proxy: { "/api": { target: "http://localhost:8091", changeOrigin: false } },
	},
	plugins: [
		paraglideVitePlugin({
			project: "./project.inlang",
			outdir: "./src/paraglide",
			strategy: ["cookie", "preferredLanguage", "baseLocale"],
			cookieName: "aorta-lang",
			emitGitIgnore: true,
			emitPrettierIgnore: false,
			emitReadme: false,
			includeEslintDisableComment: false,
		}),
		tanstackStart({ router: { basepath: "/app" } }),
		viteReact(),
		tailwindcss(),
	],
});
