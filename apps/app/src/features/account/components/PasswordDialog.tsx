import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogPanel,
	DialogPopup,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import { changePasswordMutation } from "#/features/account/services/accountQueries";
import { TextField } from "#/features/auth/components/TextField";
import { passwordField } from "#/features/auth/schemas/auth.schema";
import { submitHandler } from "#/features/auth/utils/form";
import { m } from "#/paraglide/messages.js";

export function PasswordDialog({ hasPassword }: { hasPassword: boolean }) {
	const [open, setOpen] = useState(false);
	const qc = useQueryClient();
	const change = useMutation(changePasswordMutation(qc));
	const form = useForm({
		defaultValues: { current_password: "", new_password: "" },
		onSubmit: ({ value }) =>
			change.mutate(value, {
				onSuccess: () => {
					setOpen(false);
					form.reset();
				},
			}),
	});

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger render={<Button variant="outline" size="sm" />}>
				{hasPassword ? m.change() : m.set()}
			</DialogTrigger>
			<DialogPopup className="sm:max-w-md">
				<form onSubmit={submitHandler(form)}>
					<DialogHeader>
						<DialogTitle>
							{hasPassword ? m.password_change_title() : m.password_set_title()}
						</DialogTitle>
						<DialogDescription>{m.password_hint()}</DialogDescription>
					</DialogHeader>
					<DialogPanel className="space-y-4">
						{hasPassword && (
							<form.Field name="current_password">
								{(field) => (
									<TextField
										field={field}
										label={m.current_password()}
										type="password"
										autoComplete="current-password"
									/>
								)}
							</form.Field>
						)}
						<form.Field
							name="new_password"
							validators={{ onBlur: passwordField, onSubmit: passwordField }}
						>
							{(field) => (
								<TextField
									field={field}
									label={m.reset_title()}
									type="password"
									autoComplete="new-password"
								/>
							)}
						</form.Field>
					</DialogPanel>
					<DialogFooter>
						<DialogClose render={<Button variant="ghost" type="button" />}>
							{m.cancel()}
						</DialogClose>
						<Button type="submit" loading={change.isPending}>
							{m.save()}
						</Button>
					</DialogFooter>
				</form>
			</DialogPopup>
		</Dialog>
	);
}
