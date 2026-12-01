import { useStore } from "@tanstack/react-form";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type ComponentType, useState } from "react";
import { LanguageSwitch } from "#/components/LanguageSwitch";
import { LogoMark } from "#/components/Logo";
import { Button } from "#/components/ui/button";
import { meQuery } from "#/features/auth/services/authQueries";
import { submitHandler } from "#/features/auth/utils/form";
import {
	type OnboardingForm,
	useOnboardingForm,
} from "#/features/onboarding/hooks/useOnboardingForm";
import { completeOnboardingMutation } from "#/features/onboarding/services/onboardingQueries";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";
import { OnboardingPreview } from "./OnboardingPreview";
import { ActivityStep, BodyStep, DashboardStep, NameStep, SleepStep } from "./OnboardingSteps";

type Step = {
	title: () => string;
	description: () => string;
	validate: ("display_name" | "birth_date" | "widgets")[];
	body: ComponentType<{ form: OnboardingForm }>;
};

const STEPS: Step[] = [
	{
		title: m.onb_name_title,
		description: m.onb_name_desc,
		validate: ["display_name"],
		body: NameStep,
	},
	{
		title: m.onb_body_title,
		description: m.onb_body_desc,
		validate: ["birth_date"],
		body: BodyStep,
	},
	{ title: m.onb_sleep_title, description: m.onb_sleep_desc, validate: [], body: SleepStep },
	{
		title: m.onb_activity_title,
		description: m.onb_activity_desc,
		validate: [],
		body: ActivityStep,
	},
	{
		title: m.onb_dashboard_title,
		description: m.onb_dashboard_desc,
		validate: ["widgets"],
		body: DashboardStep,
	},
];

export function OnboardingContent() {
	const qc = useQueryClient();
	const navigate = useNavigate();
	const { data: user } = useSuspenseQuery(meQuery());
	const [step, setStep] = useState(0);
	const complete = useMutation(completeOnboardingMutation(qc));
	const form = useOnboardingForm(user, (values) =>
		complete.mutate(values, { onSuccess: () => navigate({ to: "/" }) }),
	);
	const values = useStore(form.store, (state) => state.values);
	const current = STEPS[step];
	const isLast = step === STEPS.length - 1;
	const StepBody = current.body;

	const handleNext = async () => {
		for (const name of current.validate) await form.validateField(name, "submit");
		const invalid = current.validate.some((name) => form.getFieldMeta(name)?.errors.length);
		if (invalid) return;
		if (isLast) {
			await form.handleSubmit();
			return;
		}
		setStep(step + 1);
	};

	return (
		<div className="grid min-h-svh bg-background lg:grid-cols-2">
			<div className="flex flex-col px-5 py-5 sm:px-8">
				<header className="flex items-center justify-between">
					<LogoMark />
					<LanguageSwitch />
				</header>
				<main className="flex flex-1 items-center justify-center py-10">
					<form className="w-full max-w-100" onSubmit={submitHandler({ handleSubmit: handleNext })}>
						<p className="font-mono text-2xs text-muted-foreground">
							{m.onb_step({ current: step + 1, total: STEPS.length })}
						</p>
						<div
							className="mt-3 grid gap-1.5"
							style={{ gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))` }}
							aria-hidden="true"
						>
							{STEPS.map((s, i) => (
								<span
									key={s.title()}
									className={cn(
										"h-1 rounded-full transition-colors duration-300",
										i <= step ? "bg-primary" : "bg-input",
									)}
								/>
							))}
						</div>
						<div
							key={step}
							className="fade-in slide-in-from-bottom-1 animate-in duration-300 ease-out"
						>
							<h1 className="mt-10 text-balance font-semibold text-display-sm leading-[1.1] tracking-[-0.03em]">
								{current.title()}
							</h1>
							<p className="mt-3 text-pretty text-base text-muted-foreground leading-relaxed">
								{current.description()}
							</p>
							<div className="mt-8">
								<StepBody form={form} />
							</div>
						</div>
						<div className="mt-10 flex items-center justify-between gap-3">
							<Button
								type="button"
								variant="ghost"
								size="lg"
								className={cn(step === 0 && "invisible")}
								onClick={() => setStep(step - 1)}
								disabled={complete.isPending}
							>
								{m.back()}
							</Button>
							<Button type="submit" size="lg" className="min-w-32" loading={complete.isPending}>
								{isLast ? m.finish() : m.continue()}
							</Button>
						</div>
					</form>
				</main>
			</div>
			<aside className="sticky top-0 hidden h-svh p-6 lg:block">
				<OnboardingPreview step={step} values={values} />
			</aside>
		</div>
	);
}
