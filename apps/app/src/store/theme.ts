import { Store } from "@tanstack/store";

export type Theme = "light" | "dark";
export type ThemeMode = Theme | "system";

const STORAGE_KEY = "pulse-theme";
const isBrowser = typeof document !== "undefined";
const darkQuery = isBrowser ? matchMedia("(prefers-color-scheme: dark)") : null;

function storedMode(): ThemeMode {
	const value = isBrowser ? localStorage.getItem(STORAGE_KEY) : null;
	return value === "light" || value === "dark" ? value : "system";
}

function resolve(mode: ThemeMode): Theme {
	if (mode !== "system") return mode;
	return darkQuery?.matches ? "dark" : "light";
}

export const themeModeStore = new Store<ThemeMode>(storedMode());
export const themeStore = new Store<Theme>(resolve(themeModeStore.state));

function apply() {
	const theme = resolve(themeModeStore.state);
	themeStore.setState(() => theme);
	document.documentElement.classList.toggle("dark", theme === "dark");
}

darkQuery?.addEventListener("change", apply);

const lastPointer = { x: 0, y: 0 };
if (isBrowser) {
	addEventListener(
		"pointerdown",
		(event) => {
			lastPointer.x = event.clientX;
			lastPointer.y = event.clientY;
		},
		{ capture: true, passive: true },
	);
}

function revealFrom(x: number, y: number, change: () => void) {
	const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
	if (calm || !document.startViewTransition) {
		change();
		return;
	}
	const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
	const transition = document.startViewTransition(change);
	transition.ready
		.then(() => {
			document.documentElement.animate(
				{ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
				{
					duration: 520,
					easing: "cubic-bezier(0.65, 0, 0.35, 1)",
					pseudoElement: "::view-transition-new(root)",
				},
			);
		})
		.catch(() => undefined);
}

export function setThemeMode(mode: ThemeMode) {
	const next = resolve(mode);
	const commit = () => {
		themeModeStore.setState(() => mode);
		if (mode === "system") localStorage.removeItem(STORAGE_KEY);
		else localStorage.setItem(STORAGE_KEY, mode);
		apply();
	};
	if (next === themeStore.state) {
		commit();
		return;
	}
	const hasPointer = lastPointer.x > 0 || lastPointer.y > 0;
	revealFrom(hasPointer ? lastPointer.x : innerWidth / 2, hasPointer ? lastPointer.y : 0, commit);
}

export function toggleTheme() {
	setThemeMode(themeStore.state === "dark" ? "light" : "dark");
}
