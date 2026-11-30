import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { useSignedIn } from "#/features/auth/hooks/useSignedIn";
import { emailField, passwordField } from "#/features/auth/schemas/auth.schema";
import { passwordForgot, passwordReset } from "#/features/auth/services/authApi";
import { submitHandler } from "#/features/auth/utils/form";
import { toast } from "#/lib/toast";
import { m } from "#/paraglide/messages.js";
import { AuthHeader, authLinkClass } from "./AuthHeader";
import { OtpForm, SentCode } from "./OtpForm";
import { TextField } from "./TextField";

export function ForgotPasswordContent() {
	const [email, setEmail] = useState<string | null>(null);
	const handleSignedIn = useSignedIn();

	const sendCode = useMutation({
		mutationFn: passwordForgot,
		onSuccess: (_data, value) => setEmail(value),
		onError: (err: Error) => toast.error(err.message),
	});
	const reset = useMutation({
		mutationFn: passwordReset,
		onSuccess: handleSignedIn,
		onError: (err: Error) => toast.error(err.message),
	});

	const emailForm = useForm({
		defaultValues: { email: "" },
		onSubmit: ({ value }) => sendCode.mutate(value.email),
	});
	const passwordForm = useForm({ defaultValues: { password: "" } });

	if (email) {
		return (
			<div className="space-y-8">
				<AuthHeader title={m.reset_title()}>
					<SentCode email={email} />
				</AuthHeader>
				<OtpForm
					submitLabel={m.change_password_submit()}
					isPending={reset.isPending}
					onBack={() => setEmail(null)}
					onSubmit={async (code) => {
						await passwordForm.validateAllFields("submit");
						if (!passwordForm.state.isValid) return;
						reset.mutate({ email, code, password: passwordForm.state.values.password });
					}}
				>
					<passwordForm.Field
						name="password"
						validators={{ onBlur: passwordField, onSubmit: passwordField }}
					>
						{(field) => (
							<TextField
								field={field}
								label={m.new_password()}
								type="password"
								autoComplete="new-password"
							/>
						)}
					</passwordForm.Field>
				</OtpForm>
			</div>
		);
	}

	return (
		<div className="space-y-8">
			<AuthHeader title={m.forgot_title()}>{m.forgot_subtitle()}</AuthHeader>
			<form className="space-y-4" onSubmit={submitHandler(emailForm)}>
				<emailForm.Field name="email" validators={{ onBlur: emailField, onSubmit: emailField }}>
					{(field) => (
						<TextField
							field={field}
							label={m.email()}
							type="email"
							autoComplete="email"
							autoFocus
						/>
					)}
				</emailForm.Field>
				<Button type="submit" size="lg" className="w-full" loading={sendCode.isPending}>
					{m.send_code()}
				</Button>
			</form>
			<p className="text-center text-muted-foreground text-sm">
				<Link to="/auth/login" className={authLinkClass}>
					{m.back_to_login()}
				</Link>
			</p>
		</div>
	);
}
