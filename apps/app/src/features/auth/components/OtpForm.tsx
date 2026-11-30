import { useForm } from "@tanstack/react-form";
import type { ReactNode } from "react";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import { OTPField, OTPFieldInput } from "#/components/ui/otp-field";
import { otpField } from "#/features/auth/schemas/auth.schema";
import { submitHandler } from "#/features/auth/utils/form";
import { m } from "#/paraglide/messages.js";
import { FieldError, fieldErrorId, hasFieldError } from "./FieldError";

const SLOTS = [0, 1, 2, 3, 4, 5];

type Props = {
	submitLabel: string;
	isPending: boolean;
	onSubmit: (code: string) => void;
	onBack: () => void;
	children?: ReactNode;
};

export function OtpForm({ submitLabel, isPending, onSubmit, onBack, children }: Props) {
	const form = useForm({
		defaultValues: { code: "" },
		onSubmit: ({ value }) => onSubmit(value.code),
	});

	return (
		<form
			className="fade-in slide-in-from-bottom-1 animate-in space-y-5 text-left duration-200 ease-out"
			onSubmit={submitHandler(form)}
		>
			<form.Field name="code" validators={{ onSubmit: otpField }}>
				{(field) => (
					<div className="space-y-2">
						<Label htmlFor={field.name}>{m.verification_code()}</Label>
						<OTPField
							className="w-full justify-between gap-2"
							length={6}
							validationType="numeric"
							value={field.state.value}
							onBlur={field.handleBlur}
							onValueChange={(value) => field.handleChange(value)}
							onValueComplete={(value) => {
								field.handleChange(value);
								if (!children) void form.handleSubmit();
							}}
						>
							{SLOTS.map((i) => (
								<OTPFieldInput
									key={i}
									id={i === 0 ? field.name : undefined}
									autoFocus={i === 0}
									aria-invalid={hasFieldError(field) || undefined}
									aria-describedby={fieldErrorId(field)}
									className="h-11 w-10 flex-1 font-medium text-base tabular-nums sm:h-10 sm:text-base"
								/>
							))}
						</OTPField>
						<FieldError field={field} />
					</div>
				)}
			</form.Field>
			{children}
			<Button type="submit" size="lg" className="w-full" loading={isPending}>
				{submitLabel}
			</Button>
			<Button
				type="button"
				variant="ghost"
				className="w-full"
				onClick={onBack}
				disabled={isPending}
			>
				{m.change_email()}
			</Button>
		</form>
	);
}

export function SentCode({ email }: { email: string }) {
	return (
		<>
			{m.code_sent_to()} <span className="font-medium text-foreground">{email}</span>.{" "}
			{m.code_spam()}
		</>
	);
}
