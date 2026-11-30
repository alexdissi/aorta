import { RiDeleteBinLine, RiFingerprintLine } from "@remixicon/react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "#/components/ui/button";
import { useAddPasskey } from "#/features/account/hooks/useAddPasskey";
import { GOOGLE_LINK_URL } from "#/features/account/services/accountApi";
import {
	deletePasskeyMutation,
	methodsQuery,
	passkeysQuery,
	unlinkGoogleMutation,
} from "#/features/account/services/accountQueries";
import { m } from "#/paraglide/messages.js";
import { longDate, timeAgo } from "#/utils/format";
import { PasswordDialog } from "./PasswordDialog";
import { SettingsRow, SettingsSection } from "./SettingsSection";

export function SignInSection() {
	const qc = useQueryClient();
	const { data: methods } = useSuspenseQuery(methodsQuery());
	const { data: passkeys } = useSuspenseQuery(passkeysQuery());
	const removePasskey = useMutation(deletePasskeyMutation(qc));
	const unlink = useMutation(unlinkGoogleMutation(qc));
	const addPasskey = useAddPasskey();
	const googleLinked = methods.providers.includes("google");

	return (
		<SettingsSection title={m.signin_title()} description={m.signin_desc()}>
			<SettingsRow
				title={m.password()}
				detail={methods.password ? m.password_set() : m.password_unset()}
				action={<PasswordDialog hasPassword={methods.password} />}
			/>
			<SettingsRow
				title={m.google()}
				detail={googleLinked ? m.google_linked() : m.google_unlinked()}
				action={
					googleLinked ? (
						<Button
							variant="outline"
							size="sm"
							loading={unlink.isPending}
							onClick={() => unlink.mutate()}
						>
							{m.unlink()}
						</Button>
					) : (
						<Button variant="outline" size="sm" render={<a href={GOOGLE_LINK_URL} />}>
							{m.link()}
						</Button>
					)
				}
			/>
			{passkeys.map((passkey) => (
				<SettingsRow
					key={passkey.id}
					title={
						<span className="flex items-center gap-2">
							<RiFingerprintLine className="size-4 text-muted-foreground" />
							{passkey.name}
						</span>
					}
					detail={
						passkey.last_used_at
							? m.passkey_used({ time: timeAgo(passkey.last_used_at) })
							: m.passkey_added_on({ date: longDate(passkey.created_at) })
					}
					action={
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label={m.passkey_delete({ name: passkey.name })}
							disabled={removePasskey.isPending}
							onClick={() => removePasskey.mutate(passkey.id)}
						>
							<RiDeleteBinLine />
						</Button>
					}
				/>
			))}
			<SettingsRow
				title={m.passkey()}
				detail={m.passkey_desc()}
				action={
					<Button
						variant="outline"
						size="sm"
						loading={addPasskey.isPending}
						onClick={() => addPasskey.mutate()}
					>
						{m.add()}
					</Button>
				}
			/>
		</SettingsSection>
	);
}
