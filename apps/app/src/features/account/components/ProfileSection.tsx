import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { updateProfileMutation } from "#/features/account/services/accountQueries";
import { nameField } from "#/features/auth/schemas/auth.schema";
import { meQuery } from "#/features/auth/services/authQueries";
import { submitHandler } from "#/features/auth/utils/form";
import { m } from "#/paraglide/messages.js";
import { SettingsSection } from "./SettingsSection";

export function ProfileSection() {
	const qc = useQueryClient();
	const { data: me } = useSuspenseQuery(meQuery());
	const save = useMutation(updateProfileMutation(qc));
	const form = useForm({
		defaultValues: { display_name: me.display_name },
		onSubmit: ({ value }) => save.mutate({ display_name: value.display_name.trim() }),
	});

	return (
		<SettingsSection title={m.profile()} description={m.profile_desc()}>
			<form className="max-w-xl space-y-4 p-4" onSubmit={submitHandler(form)}>
				<form.Field name="display_name" validators={{ onBlur: nameField }}>
					{(field) => (
						<div className="space-y-2">
							<Label htmlFor={field.name}>{m.full_name()}</Label>
							<Input
								id={field.name}
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(e) => field.handleChange(e.target.value)}
								autoComplete="name"
							/>
						</div>
					)}
				</form.Field>
				<div className="space-y-2">
					<Label htmlFor="email">{m.email()}</Label>
					<Input id="email" value={me.email} disabled />
				</div>
				<form.Subscribe selector={(s) => s.isDirty}>
					{(isDirty) => (
						<Button type="submit" disabled={!isDirty} loading={save.isPending}>
							{m.save()}
						</Button>
					)}
				</form.Subscribe>
			</form>
		</SettingsSection>
	);
}
