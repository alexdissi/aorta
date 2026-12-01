import {
	RiBikeLine,
	RiBoxingLine,
	RiFootprintLine,
	RiPingPongLine,
	RiPulseLine,
	RiRunLine,
	RiWalkLine,
} from "@remixicon/react";
import type { ComponentType } from "react";

export type SportKind = "run" | "walk" | "ride" | "swim" | "racket" | "strength" | "other";

const RULES: [RegExp, SportKind][] = [
	[/RUN|JOG/, "run"],
	[/WALK|HIK/, "walk"],
	[/BIK|CYCL|SPIN/, "ride"],
	[/SWIM/, "swim"],
	[/RACKET|TENNIS|PADEL|SQUASH|BADMINTON/, "racket"],
	[/STRENGTH|WEIGHT|CLIMB|CROSSFIT|BOX/, "strength"],
];

export function sportOf(type: string | null | undefined): SportKind {
	const t = (type ?? "").toUpperCase();
	return RULES.find(([re]) => re.test(t))?.[1] ?? "other";
}

export const SPORT_ICON: Record<SportKind, ComponentType<{ className?: string }>> = {
	run: RiRunLine,
	walk: RiWalkLine,
	ride: RiBikeLine,
	swim: RiFootprintLine,
	racket: RiPingPongLine,
	strength: RiBoxingLine,
	other: RiPulseLine,
};

export const SPORT_DISTANCE: Record<SportKind, boolean> = {
	run: true,
	walk: true,
	ride: true,
	swim: true,
	racket: false,
	strength: false,
	other: false,
};
