import type { ReactNode } from "react";
import leaves from "#/assets/leaves.webp";
import meadow from "#/assets/meadow.webp";
import mist from "#/assets/mist.webp";
import night from "#/assets/night.webp";
import type { OnboardingValues } from "#/features/onboarding/schemas/onboarding.schema";
import { m } from "#/paraglide/messages.js";
import { addMinutes, ageFrom, sleepDuration, wholeNumber } from "#/utils/format";

const PHOTOS = [mist, leaves, night, meadow];
const NIGHT_STAGES = [3, 2, 2, 1, 1, 2, 3, 2, 1, 2, 2, 3, 3, 2, 1, 2, 3, 3, 4, 3].map(
	(stage, position) => ({
		id: `stage-${position}`,
		stage,
	}),
);
const STAGE_COLORS = ["#4f46e5", "#8f9bff", "#b49cff", "#ffb38a"];

function Card({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="glass w-full max-w-[400px] rounded-[18px] p-6 text-left text-white">
			<p className="font-mono text-[11px] text-white/70">{label}</p>
			{children}
		</div>
	);
}

function NamePreview({ name }: { name: string }) {
	return (
		<Card label={m.preview_today()}>
			<p className="mt-3 truncate font-semibold text-[32px] leading-tight tracking-[-0.03em]">
				{name.trim() || m.preview_you()}
			</p>
			<p className="mt-2 text-[14px] text-white/75">{m.preview_morning()}</p>
		</Card>
	);
}

function BodyPreview({ birthDate }: { birthDate: string }) {
	const age = birthDate ? ageFrom(birthDate) : null;
	return (
		<Card label={m.preview_aorta_age()}>
			<div className="mt-4 grid grid-cols-2 divide-x divide-white/15">
				<div className="pr-5">
					<p className="text-[13px] text-white/70">{m.preview_age()}</p>
					<p className="mt-1 font-medium text-[28px] tabular-nums tracking-tight">
						{age === null ? "—" : m.preview_years({ age })}
					</p>
				</div>
				<div className="pl-5">
					<p className="text-[13px] text-white/70">{m.preview_aorta_age()}</p>
					<p className="mt-2 text-[14px] text-white/85 leading-snug">{m.preview_after_week()}</p>
				</div>
			</div>
		</Card>
	);
}

function SleepPreview({ minutes, bedtime }: { minutes: number; bedtime: string }) {
	return (
		<Card label={m.sleep_goal()}>
			<p className="mt-3 font-medium text-[36px] tabular-nums leading-none tracking-tight">
				{sleepDuration(minutes)}
			</p>
			{bedtime && (
				<p className="mt-2 text-[14px] text-white/75 tabular-nums">
					{m.preview_window({ bed: bedtime, wake: addMinutes(bedtime, minutes) })}
				</p>
			)}
			<div className="mt-6 flex h-14 items-end gap-[3px]">
				{NIGHT_STAGES.map(({ id, stage }) => (
					<span
						key={id}
						className="flex-1 rounded-[2px]"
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
					<p className="font-medium text-[28px] tabular-nums leading-none tracking-tight">
						{m.preview_steps({ count: wholeNumber(steps) })}
					</p>
					<p className="mt-2 text-[14px] text-white/75">{m.preview_zone({ count: zone })}</p>
				</div>
			</div>
		</Card>
	);
}

export function OnboardingPreview({ step, values }: { step: number; values: OnboardingValues }) {
	return (
		<div
			className="relative isolate flex h-full items-center justify-center overflow-hidden rounded-[20px] px-10"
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
			</div>
		</div>
	);
}
