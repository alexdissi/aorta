import { RiFingerprintLine } from "@remixicon/react";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { usePasskeyLogin } from "#/features/auth/hooks/usePasskeyLogin";
import { useSignedIn } from "#/features/auth/hooks/useSignedIn";
import { emailField } from "#/features/auth/schemas/auth.schema";
import { passwordLogin } from "#/features/auth/services/authApi";
import { submitHandler } from "#/features/auth/utils/form";
import { oauthErrorMessage } from "#/features/auth/utils/redirect";
import { toast } from "#/lib/toast";
import { m } from "#/paraglide/messages.js";
import { AuthHeader, authLinkClass, OrDivider } from "./AuthHeader";
import { GoogleButton } from "./GoogleButton";
import { TextField } from "./TextField";

const route = getRouteApi("/auth/login");

export function LoginContent() {
	const { redirect, error } = route.useSearch();
	const handleSignedIn = useSignedIn(redirect);
	const oauthError = oauthErrorMessage(error);

	const passwordMutation = useMutation({
		mutationFn: passwordLogin,
		onSuccess: handleSignedIn,
		onError: (err: Error) => toast.error(err.message),
	});
	const passkeyMutation = usePasskeyLogin(handleSignedIn);
	const isPending = passwordMutation.isPending || passkeyMutation.isPending;

	const form = useForm({
		defaultValues: { email: "", password: "" },
		onSubmit: ({ value }) => passwordMutation.mutate(value),
	});

	return (
		<div className="space-y-8">
			<AuthHeader title={m.login_title()}>{m.login_subtitle()}</AuthHeader>
			{oauthError && (
				<p
					role="alert"
					className="rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-destructive-foreground text-sm"
				>
					{oauthError}
				</p>
			)}
			<div className="grid grid-cols-2 gap-2.5">
				<GoogleButton disabled={isPending} />
				<Button
					type="button"
					variant="outline"
					size="lg"
					className="w-full"
					loading={passkeyMutation.isPending}
					disabled={passwordMutation.isPending}
					onClick={() => passkeyMutation.mutate()}
				>
					<RiFingerprintLine />
					Passkey
				</Button>
			</div>
			<OrDivider label={m.or_with_email()} />
			<form className="space-y-4" onSubmit={submitHandler(form)}>
				<form.Field name="email" validators={{ onBlur: emailField }}>
					{(field) => (
						<TextField
							field={field}
							label={m.email()}
							type="email"
							autoComplete="username webauthn"
						/>
					)}
				</form.Field>
				<form.Field name="password">
					{(field) => (
						<TextField
							field={field}
							label={m.password()}
							type="password"
							autoComplete="current-password"
							aside={
								<Link
									to="/auth/forgot-password"
									className="rounded-sm text-muted-foreground text-xs outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
								>
									{m.forgot_link()}
								</Link>
							}
						/>
					)}
				</form.Field>
				<Button
					type="submit"
					size="lg"
					className="w-full"
					loading={passwordMutation.isPending}
					disabled={passkeyMutation.isPending}
				>
					{m.sign_in()}
				</Button>
			</form>
			<p className="text-center text-muted-foreground text-sm">
				{m.no_account()}{" "}
				<Link to="/auth/register" className={authLinkClass}>
					{m.create_account()}
				</Link>
			</p>
		</div>
	);
}
