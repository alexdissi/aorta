import { RiFingerprintLine } from "@remixicon/react";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { useSignedIn } from "#/features/auth/hooks/useSignedIn";
import { emailField, passwordField } from "#/features/auth/schemas/auth.schema";
import {
	passkeyRegister,
	passkeyRegisterFinish,
	passkeyRegisterVerify,
	passwordRegister,
	passwordRegisterVerify,
} from "#/features/auth/services/authApi";
import { submitHandler } from "#/features/auth/utils/form";
import { createPasskeyCredential, passkeyErrorMessage } from "#/features/auth/utils/webauthn";
import { toast } from "#/lib/toast";
import { m } from "#/paraglide/messages.js";
import { AuthHeader, authLinkClass, OrDivider } from "./AuthHeader";
import { GoogleButton } from "./GoogleButton";
import { OtpForm, SentCode } from "./OtpForm";
import { TextField } from "./TextField";

type Method = "password" | "passkey";
type Pending = { method: Method; email: string; flowId: string };

export function RegisterContent() {
	const [method, setMethod] = useState<Method>("password");
	const [pending, setPending] = useState<Pending | null>(null);
	const handleSignedIn = useSignedIn();

	const sendCode = useMutation({
		mutationFn: async (value: { email: string; password: string }) => {
			if (method === "passkey") {
				await passkeyRegister(value.email);
				return "";
			}
			return passwordRegister(value);
		},
		onSuccess: (flowId, value) => setPending({ method, email: value.email, flowId }),
		onError: (err: Error) => toast.error(err.message),
	});

	const verify = useMutation({
		mutationFn: async ({ email, flowId, code }: Pending & { code: string }) => {
			if (pending?.method === "password") {
				await passwordRegisterVerify({ flow_id: flowId, email, code });
				return;
			}
			const ceremony = await passkeyRegisterVerify({ email, code });
			const credential = await createPasskeyCredential(ceremony.options);
			await passkeyRegisterFinish(ceremony.flow_id, credential);
		},
		onSuccess: handleSignedIn,
		onError: (err: Error) => toast.error(passkeyErrorMessage(err)),
	});

	const form = useForm({
		defaultValues: { email: "", password: "" },
		onSubmit: ({ value }) => sendCode.mutate(value),
	});

	if (pending) {
		return (
			<div className="space-y-8">
				<AuthHeader title={m.verify_title()}>
					<SentCode email={pending.email} />
					{pending.method === "passkey" && ` ${m.passkey_next()}`}
				</AuthHeader>
				<OtpForm
					submitLabel={pending.method === "passkey" ? m.create_passkey() : m.activate_account()}
					isPending={verify.isPending}
					onSubmit={(code) => verify.mutate({ ...pending, code })}
					onBack={() => setPending(null)}
				/>
			</div>
		);
	}

	return (
		<div className="space-y-8">
			<AuthHeader title={m.register_title()} badge={m.register_badge()}>
				{m.register_subtitle()}
			</AuthHeader>
			<div className="grid grid-cols-2 gap-2.5">
				<GoogleButton disabled={sendCode.isPending} />
				<Button
					type="button"
					variant="outline"
					size="lg"
					className="w-full"
					aria-pressed={method === "passkey"}
					data-pressed={method === "passkey" || undefined}
					onClick={() => setMethod(method === "passkey" ? "password" : "passkey")}
				>
					<RiFingerprintLine />
					Passkey
				</Button>
			</div>
			<OrDivider label={method === "passkey" ? m.with_passkey() : m.or_with_email()} />
			<form className="space-y-4" onSubmit={submitHandler(form)}>
				<form.Field name="email" validators={{ onBlur: emailField }}>
					{(field) => (
						<TextField field={field} label={m.email()} type="email" autoComplete="email" />
					)}
				</form.Field>
				{method === "password" && (
					<form.Field
						name="password"
						validators={{ onBlur: passwordField, onSubmit: passwordField }}
					>
						{(field) => (
							<TextField
								field={field}
								label={m.password()}
								type="password"
								autoComplete="new-password"
							/>
						)}
					</form.Field>
				)}
				<Button type="submit" size="lg" className="w-full" loading={sendCode.isPending}>
					{m.send_code()}
				</Button>
			</form>
			<div className="space-y-5 text-center text-sm">
				<p className="text-muted-foreground">
					{m.has_account()}{" "}
					<Link to="/auth/login" className={authLinkClass}>
						{m.sign_in()}
					</Link>
				</p>
				<p className="text-pretty text-muted-foreground text-xs leading-relaxed">
					{m.terms_prefix()}{" "}
					<a href="/terms" className="underline underline-offset-2 hover:text-foreground">
						{m.terms_link()}
					</a>{" "}
					{m.terms_and()}{" "}
					<a href="/privacy" className="underline underline-offset-2 hover:text-foreground">
						{m.privacy_link()}
					</a>
					. {m.not_medical()}
				</p>
			</div>
		</div>
	);
}
