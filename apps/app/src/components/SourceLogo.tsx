import google from "#/assets/google.svg";
import apple from "#/assets/sources/apple.svg";
import garmin from "#/assets/sources/garmin.webp";
import oura from "#/assets/sources/oura.webp";
import polar from "#/assets/sources/polar.webp";
import strava from "#/assets/sources/strava.webp";
import whoop from "#/assets/sources/whoop.webp";
import { cn } from "#/lib/utils";

export type SourceKey =
	| "google_health"
	| "apple_health"
	| "garmin"
	| "oura"
	| "polar"
	| "whoop"
	| "strava";

const LOGOS: Record<SourceKey, { src: string; bleed: boolean; background: string }> = {
	google_health: { src: google, bleed: false, background: "#fff" },
	apple_health: { src: apple, bleed: false, background: "#fff" },
	garmin: { src: garmin, bleed: true, background: "#fff" },
	oura: { src: oura, bleed: true, background: "#000" },
	polar: { src: polar, bleed: true, background: "#fff" },
	whoop: { src: whoop, bleed: false, background: "#000" },
	strava: { src: strava, bleed: true, background: "#fc4c02" },
};

export function SourceLogo({ source, className }: { source: SourceKey; className?: string }) {
	const logo = LOGOS[source];
	return (
		<span
			className={cn(
				"grid size-9 shrink-0 place-items-center overflow-hidden rounded-[10px] ring-1 ring-black/8 dark:ring-white/10",
				className,
			)}
			style={{ background: logo.background }}
		>
			<img
				src={logo.src}
				alt=""
				className={logo.bleed ? "size-full object-cover" : "size-5 object-contain"}
			/>
		</span>
	);
}

export function isSourceKey(value: string): value is SourceKey {
	return value in LOGOS;
}
