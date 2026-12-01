import {
	RiDashboard3Line,
	RiFlag2Line,
	RiFootprintLine,
	RiHeartLine,
	RiHeartPulseLine,
	RiMoonClearLine,
	RiPulseLine,
	RiRunLine,
} from "@remixicon/react";
import type { ComponentType, ReactNode } from "react";
import type { User } from "#/features/auth/schemas/auth.schema";
import type {
	HealthDay,
	ScoreDay,
	SleepSession,
	Workout,
} from "#/features/health/schemas/health.schema";
import { m } from "#/paraglide/messages.js";
import { EffortWidget } from "./components/EffortWidget";
import { GoalsWidget } from "./components/GoalsWidget";
import { MetricWidget } from "./components/MetricWidget";
import { RecoveryWidget } from "./components/RecoveryWidget";
import { ScoresWidget } from "./components/ScoresWidget";
import { SleepWidget } from "./components/SleepWidget";
import { StressWidget } from "./components/StressWidget";
import { WorkoutWidget } from "./components/WorkoutWidget";
import type { WidgetPlacement } from "./services/dashboardApi";
import type { WidgetSize } from "./size";

export type DashboardData = {
	me: User;
	today: string;
	scores: ScoreDay[];
	days: HealthDay[];
	workouts: Workout[];
	nights: SleepSession[];
	todayDay: HealthDay | undefined;
	night: SleepSession | undefined;
	nightScore: ScoreDay | undefined;
	todayScore: ScoreDay | undefined;
};

type Widget = {
	label: () => string;
	icon: ComponentType<{ className?: string }>;
	sizes: WidgetSize[];
	render: (d: DashboardData, size: WidgetSize) => ReactNode;
};

export const WIDGETS = {
	scores: {
		label: () => m.widget_scores(),
		icon: RiDashboard3Line,
		sizes: ["w", "m", "l"],
		render: (d, size) => (
			<ScoresWidget
				recovery={d.todayScore?.recovery ?? d.scores.at(-1)?.recovery ?? null}
				sleep={d.nightScore?.sleep ?? null}
				effort={d.todayScore?.effort ?? null}
				size={size}
			/>
		),
	},
	goals: {
		label: () => m.goals_title(),
		icon: RiFlag2Line,
		sizes: ["s", "w", "m"],
		render: (d, size) => (
			<GoalsWidget
				me={d.me}
				day={d.todayDay}
				night={d.night?.wake_day === d.today ? d.night : undefined}
				size={size}
			/>
		),
	},
	recovery: {
		label: () => m.metric_recovery(),
		icon: RiHeartPulseLine,
		sizes: ["s", "w", "m", "l"],
		render: (d, size) => <RecoveryWidget scores={d.scores} today={d.today} size={size} />,
	},
	stress: {
		label: () => m.stress_today(),
		icon: RiPulseLine,
		sizes: ["s", "w", "m", "l"],
		render: (_, size) => <StressWidget size={size} />,
	},
	sleep: {
		label: () => m.metric_sleep(),
		icon: RiMoonClearLine,
		sizes: ["s", "w", "m", "l"],
		render: (d, size) => (
			<SleepWidget
				night={d.night}
				nights={d.nights}
				score={d.nightScore?.sleep ?? null}
				goal={d.me.goals.sleep_minutes}
				today={d.today}
				timeZone={d.me.timezone}
				size={size}
			/>
		),
	},
	effort: {
		label: () => m.metric_effort(),
		icon: RiRunLine,
		sizes: ["s", "w", "m", "l"],
		render: (d, size) => (
			<EffortWidget
				today={d.today}
				day={d.todayDay}
				scores={d.scores}
				workout={d.workouts[0]}
				size={size}
			/>
		),
	},
	hrv: {
		label: () => m.driver_hrv(),
		icon: RiPulseLine,
		sizes: ["s", "w", "m"],
		render: (d, size) => <MetricWidget kind="hrv" days={d.days} today={d.today} size={size} />,
	},
	resting_hr: {
		label: () => m.driver_resting_hr(),
		icon: RiHeartLine,
		sizes: ["s", "w", "m"],
		render: (d, size) => (
			<MetricWidget kind="resting_hr" days={d.days} today={d.today} size={size} />
		),
	},
	steps: {
		label: () => m.goal_steps(),
		icon: RiFootprintLine,
		sizes: ["s", "w", "m"],
		render: (d, size) => (
			<MetricWidget
				kind="steps"
				days={d.days}
				today={d.today}
				goal={d.me.goals.steps}
				size={size}
			/>
		),
	},
	workout: {
		label: () => m.widget_workout(),
		icon: RiRunLine,
		sizes: ["s", "w"],
		render: (d, size) => <WorkoutWidget workout={d.workouts[0]} size={size} />,
	},
} satisfies Record<string, Widget>;

export type WidgetKind = keyof typeof WIDGETS;

export const isKind = (k: string): k is WidgetKind => k in WIDGETS;

export const DEFAULT_LAYOUT: WidgetPlacement[] = [
	{ kind: "scores", size: "w" },
	{ kind: "goals", size: "w" },
	{ kind: "recovery", size: "m" },
	{ kind: "stress", size: "m" },
	{ kind: "sleep", size: "m" },
	{ kind: "effort", size: "m" },
	{ kind: "hrv", size: "s" },
	{ kind: "resting_hr", size: "s" },
	{ kind: "steps", size: "s" },
	{ kind: "workout", size: "s" },
];

export function layoutOf(saved: WidgetPlacement[] | null | undefined): WidgetPlacement[] {
	const source = saved ?? DEFAULT_LAYOUT;
	return source.filter(
		(w) => isKind(w.kind) && (WIDGETS[w.kind].sizes as WidgetSize[]).includes(w.size),
	);
}

export const STARTER_WIDGETS: WidgetKind[] = [
	"scores",
	"recovery",
	"sleep",
	"stress",
	"hrv",
	"steps",
];

export const WIDGET_DESCRIPTION: Record<WidgetKind, () => string> = {
	scores: () => m.widget_desc_scores(),
	goals: () => m.widget_desc_goals(),
	recovery: () => m.widget_desc_recovery(),
	stress: () => m.widget_desc_stress(),
	sleep: () => m.widget_desc_sleep(),
	effort: () => m.widget_desc_effort(),
	hrv: () => m.widget_desc_hrv(),
	resting_hr: () => m.widget_desc_resting_hr(),
	steps: () => m.widget_desc_steps(),
	workout: () => m.widget_desc_workout(),
};
