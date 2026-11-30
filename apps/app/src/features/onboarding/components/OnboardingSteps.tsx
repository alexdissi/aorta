import { GoalSlider } from "#/components/GoalSlider";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { TextField } from "#/features/auth/components/TextField";
import type { OnboardingForm } from "#/features/onboarding/hooks/useOnboardingForm";
import {
	birthDateField,
	displayNameField,
	latestBirthDate,
	type Sex,
} from "#/features/onboarding/schemas/onboarding.schema";
import { m } from "#/paraglide/messages.js";
import { sleepDuration, wholeNumber } from "#/utils/format";

export function NameStep({ form }: { form: OnboardingForm }) {
	return (
		<form.Field
			name="display_name"
			validators={{ onBlur: displayNameField, onSubmit: displayNameField }}
		>
			{(field) => <TextField field={field} label={m.full_name()} autoComplete="name" autoFocus />}
		</form.Field>
	);
}

const SEXES: { value: Sex | null; label: () => string }[] = [
	{ value: "female", label: m.sex_female },
	{ value: "male", label: m.sex_male },
	{ value: null, label: m.sex_none },
];

export function BodyStep({ form }: { form: OnboardingForm }) {
	return (
		<div className="space-y-5">
			<form.Field
				name="birth_date"
				validators={{ onBlur: birthDateField, onSubmit: birthDateField }}
			>
				{(field) => (
					<TextField
						field={field}
						label={m.birth_date()}
						type="date"
						min="1900-01-01"
						max={latestBirthDate()}
						autoComplete="bday"
					/>
				)}
			</form.Field>
			<form.Field name="sex">
				{(field) => (
					<div className="space-y-2">
						<Label id="sex-label">{m.sex()}</Label>
						<div role="radiogroup" aria-labelledby="sex-label" className="grid grid-cols-3 gap-2">
							{SEXES.map((option) => (
								<label
									key={option.value ?? "none"}
									className="flex h-9 cursor-pointer items-center justify-center rounded-lg border border-input px-2 text-center text-sm transition-colors hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring sm:h-8.5"
								>
									<input
										type="radio"
										name="sex"
										className="sr-only"
										checked={field.state.value === option.value}
										onChange={() => field.handleChange(option.value)}
									/>
									{option.label()}
								</label>
							))}
						</div>
					</div>
				)}
			</form.Field>
		</div>
	);
}

export function SleepStep({ form }: { form: OnboardingForm }) {
	return (
		<div className="space-y-7">
			<form.Field name="goals.sleep_minutes">
				{(field) => (
					<GoalSlider
						label={m.sleep_goal()}
						value={field.state.value}
						display={sleepDuration(field.state.value)}
						min={360}
						max={600}
						step={15}
						color="var(--sleep)"
						onChange={field.handleChange}
					/>
				)}
			</form.Field>
			<form.Field name="goals.bedtime">
				{(field) => (
					<div className="space-y-2">
						<div className="flex items-baseline justify-between gap-4">
							<Label htmlFor="bedtime">{m.bedtime()}</Label>
							<span className="text-muted-foreground text-xs">{m.bedtime_hint()}</span>
						</div>
						<Input
							id="bedtime"
							type="time"
							size="lg"
							value={field.state.value}
							onChange={(e) => field.handleChange(e.target.value)}
						/>
					</div>
				)}
			</form.Field>
		</div>
	);
}

export function ActivityStep({ form }: { form: OnboardingForm }) {
	return (
		<div className="space-y-7">
			<form.Field name="goals.steps">
				{(field) => (
					<GoalSlider
						label={m.steps_goal()}
						value={field.state.value}
						display={wholeNumber(field.state.value)}
						min={2000}
						max={20000}
						step={500}
						color="var(--effort)"
						onChange={field.handleChange}
					/>
				)}
			</form.Field>
			<form.Field name="goals.zone_minutes">
				{(field) => (
					<GoalSlider
						label={m.zone_goal()}
						value={field.state.value}
						display={`${field.state.value} min`}
						min={5}
						max={90}
						step={1}
						color="var(--effort)"
						onChange={field.handleChange}
					/>
				)}
			</form.Field>
		</div>
	);
}
