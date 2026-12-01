import type { ReactNode } from "react";
import leaves from "#/assets/leaves.webp";
import meadow from "#/assets/meadow.webp";
import mist from "#/assets/mist.webp";
import night from "#/assets/night.webp";
import pines from "#/assets/pines.webp";
import { composeLayout } from "#/features/dashboard/compose";
import type { WidgetPlacement } from "#/features/dashboard/services/dashboardApi";
import type { WidgetSize } from "#/features/dashboard/size";
import { isKind, WIDGETS, type WidgetKind } from "#/features/dashboard/widgets";
import type { OnboardingValues } from "#/features/onboarding/schemas/onboarding.schema";
import { m } from "#/paraglide/messages.js";
import { addMinutes, ageFrom, sleepDuration, wholeNumber } from "#/utils/format";

const PHOTOS = [mist, leaves, night, meadow, pines];
const NIGHT_STAGES = [3, 2, 2, 1, 1, 2, 3, 2, 1, 2, 2, 3, 3, 2, 1, 2, 3, 3, 4, 3].map(
	(stage, position) => ({
		id: `stage-${position}`,
		stage,
	}),
);
const STAGE_COLORS = ["#4f46e5", "#8f9bff", "#b49cff", "#ffb38a"];

function Card({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="glass w-full max-w-100 rounded-2xl p-6 text-left text-white">
			<p className="font-mono text-2xs text-white/70">{label}</p>
			{children}
		</div>
	);
}

function NamePreview({ name }: { name: string }) {
	return (
		<Card label={m.preview_today()}>
			<p className="mt-3 truncate font-semibold text-display-sm leading-tight tracking-[-0.03em]">
				{name.trim() || m.preview_you()}
			</p>
			<p className="mt-2 text-sm text-white/75">{m.preview_morning()}</p>
		</Card>
	);
}

function BodyPreview({ birthDate }: { birthDate: string }) {
	const age = birthDate ? ageFrom(birthDate) : null;
	return (
		<Card label={m.preview_aorta_age()}>
			<div className="mt-4 grid grid-cols-2 divide-x divide-white/15">
				<div className="pr-5">
					<p className="text-sm text-white/70">{m.preview_age()}</p>
					<p className="mt-1 font-medium text-title tabular-nums tracking-tight">
						{age === null ? "—" : m.preview_years({ age })}
					</p>
				</div>
				<div className="pl-5">
					<p className="text-sm text-white/70">{m.preview_aorta_age()}</p>
					<p className="mt-2 text-sm text-white/85 leading-snug">{m.preview_after_week()}</p>
				</div>
			</div>
		</Card>
	);
}

function SleepPreview({ minutes, bedtime }: { minutes: number; bedtime: string }) {
	return (
		<Card label={m.sleep_goal()}>
			<p className="mt-3 font-medium text-display tabular-nums leading-none tracking-tight">
				{sleepDuration(minutes)}
			</p>
			{bedtime && (
				<p className="mt-2 text-sm text-white/75 tabular-nums">
					{m.preview_window({ bed: bedtime, wake: addMinutes(bedtime, minutes) })}
				</p>
			)}
			<div className="mt-6 flex h-14 items-end gap-0.75">
				{NIGHT_STAGES.map(({ id, stage }) => (
					<span
						key={id}
						className="flex-1 rounded-xs"
						style={{ height: `${stage * 25}%`, background: STAGE_COLORS[stage - 1] }}
					/>
				))}
			</div>
		</Card>
	);
}

function ActivityPreview({ steps, zone }: { steps: number; zone: number }) {
	const circumference = 2 * Math.PI * 34;
	return (
		<Card label={m.preview_today()}>
			<div className="mt-4 flex items-center gap-5">
				<svg viewBox="0 0 80 80" className="size-20 shrink-0 -rotate-90" aria-hidden="true">
					<circle
						cx="40"
						cy="40"
						r="34"
						fill="none"
						stroke="rgb(255 255 255 / 18%)"
						strokeWidth="7"
					/>
					<circle
						cx="40"
						cy="40"
						r="34"
						fill="none"
						stroke="#4cc38a"
						strokeWidth="7"
						strokeLinecap="round"
						strokeDasharray={circumference}
						strokeDashoffset={circumference * 0.35}
					/>
				</svg>
				<div className="min-w-0">
					<p className="font-medium text-title tabular-nums leading-none tracking-tight">
						{m.preview_steps({ count: wholeNumber(steps) })}
					</p>
					<p className="mt-2 text-sm text-white/75">{m.preview_zone({ count: zone })}</p>
				</div>
			</div>
		</Card>
	);
}

const BARS = [0.55, 0.4, 0.7, 0.5, 0.85, 0.6, 0.75];
const SPAN: Record<WidgetSize, string> = {
	s: "col-span-1 row-span-1",
	w: "col-span-2 row-span-1",
	m: "col-span-2 row-span-2",
	l: "col-span-4 row-span-2",
};

function MiniRing({ value, color, size = 30 }: { value: number; color: string; size?: number }) {
	const c = 2 * Math.PI * 15;
	return (
		<svg viewBox="0 0 36 36" style={{ width: size, height: size }} className="-rotate-90 shrink-0">
			<circle cx="18" cy="18" r="15" fill="none" stroke="rgb(255 255 255 / 18%)" strokeWidth="4" />
			<circle
				cx="18"
				cy="18"
				r="15"
				fill="none"
				stroke={color}
				strokeWidth="4"
				strokeLinecap="round"
				strokeDasharray={c}
				strokeDashoffset={c * (1 - value)}
			/>
		</svg>
	);
}

function Glyph({ kind, size }: { kind: WidgetKind; size: WidgetSize }) {
	const tall = size === "m" || size === "l";
	if (kind === "scores")
		return (
			<div className="flex flex-1 items-center justify-around">
				<MiniRing value={0.35} color="#ff9a6b" size={tall ? 44 : 26} />
				<MiniRing value={0.86} color="#4cc38a" size={tall ? 44 : 26} />
				<MiniRing value={0.92} color="#8f9bff" size={tall ? 44 : 26} />
			</div>
		);
	if (kind === "recovery" || kind === "goals")
		return (
			<div className="flex flex-1 items-center gap-3">
				<MiniRing
					value={kind === "goals" ? 0.6 : 0.86}
					color={kind === "goals" ? "#8f9bff" : "#4cc38a"}
					size={tall ? 52 : 26}
				/>
				{size !== "s" && (
					<div className="flex-1 space-y-1.5">
						<span className="block h-1.5 w-3/4 rounded-full bg-white/30" />
						<span className="block h-1.5 w-1/2 rounded-full bg-white/20" />
					</div>
				)}
			</div>
		);
	if (kind === "stress")
		return (
			<svg
				viewBox="0 0 100 30"
				preserveAspectRatio="none"
				className="h-full max-h-16 w-full flex-1"
			>
				<path
					d="M0,24 L12,25 L22,22 L32,24 L42,23 L52,14 L58,18 L66,9 L74,16 L84,13 L100,17"
					fill="none"
					stroke="#4cb7a5"
					strokeWidth="2"
					vectorEffect="non-scaling-stroke"
				/>
			</svg>
		);
	if (kind === "workout")
		return (
			<svg
				viewBox="0 0 100 30"
				preserveAspectRatio="none"
				className="h-full max-h-10 w-full flex-1"
			>
				<path
					d="M4,24 C20,4 30,28 46,14 S78,4 96,10"
					fill="none"
					stroke="#ff9a6b"
					strokeWidth="2.5"
					strokeLinecap="round"
					vectorEffect="non-scaling-stroke"
				/>
			</svg>
		);
	const color =
		kind === "sleep" || kind === "hrv" ? "#8f9bff" : kind === "resting_hr" ? "#f0a0a8" : "#ff9a6b";
	return (
		<div className="flex flex-1 items-end gap-0.75">
			{BARS.slice(0, size === "s" ? 5 : 7).map((h, i) => (
				<span
					key={`${kind}-${h}`}
					className="flex-1 rounded-xs"
					style={{
						height: `${h * 100}%`,
						background: color,
						opacity: i === (size === "s" ? 4 : 6) ? 1 : 0.55,
					}}
				/>
			))}
		</div>
	);
}

function DashboardPreview({ widgets }: { widgets: string[] }) {
	const layout = composeLayout(widgets).filter((w): w is WidgetPlacement & { kind: WidgetKind } =>
		isKind(w.kind),
	);
	return (
		<div className="glass w-full max-w-140 rounded-2xl p-4 text-white">
			<p className="px-1 pb-3 font-mono text-2xs text-white/70">{m.preview_dashboard()}</p>
			{layout.length === 0 ? (
				<p className="px-1 pb-2 text-sm text-white/80">{m.preview_dashboard_empty()}</p>
			) : (
				<div className="grid auto-rows-[3.75rem] grid-cols-4 gap-2">
					{layout.map((w) => {
						const widget = WIDGETS[w.kind];
						return (
							<div
								key={w.kind}
								className={`fade-in zoom-in-95 flex animate-in flex-col gap-2 rounded-xl bg-white/12 p-2.5 ring-1 ring-white/15 duration-300 ${SPAN[w.size]}`}
							>
								<p className="flex items-center gap-1.5 truncate text-2xs text-white/85">
									<widget.icon className="size-3 shrink-0" />
									<span className="truncate">{widget.label()}</span>
								</p>
								<div className="flex min-h-0 flex-1">
									<Glyph kind={w.kind} size={w.size} />
								</div>
							</div>
						);
					})}
				</div>
			)}
		</div>
	);
}

export function OnboardingPreview({ step, values }: { step: number; values: OnboardingValues }) {
	return (
		<div
			className="relative isolate flex h-full items-center justify-center overflow-hidden rounded-2xl px-10"
			aria-hidden="true"
		>
			{PHOTOS.map((photo, i) => (
				<img
					key={photo}
					src={photo}
					alt=""
					className="absolute inset-0 -z-20 size-full object-cover transition-opacity duration-700"
					style={{ opacity: i === step ? 1 : 0 }}
				/>
			))}
			<div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(6_10_20/35%),rgb(6_10_20/15%)_50%,rgb(6_10_20/45%))]" />
			<div
				key={step}
				className="fade-in slide-in-from-bottom-2 flex w-full animate-in justify-center duration-500"
			>
				{step === 0 && <NamePreview name={values.display_name} />}
				{step === 1 && <BodyPreview birthDate={values.birth_date} />}
				{step === 2 && (
					<SleepPreview minutes={values.goals.sleep_minutes} bedtime={values.goals.bedtime} />
				)}
				{step === 3 && (
					<ActivityPreview steps={values.goals.steps} zone={values.goals.zone_minutes} />
				)}
				{step === 4 && <DashboardPreview widgets={values.widgets} />}
			</div>
		</div>
	);
}
