import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogPopup,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import { deleteAccountMutation } from "#/features/account/services/accountQueries";
import { m } from "#/paraglide/messages.js";
import { SettingsRow, SettingsSection } from "./SettingsSection";

export function DeleteAccountSection() {
	const qc = useQueryClient();
	const remove = useMutation(deleteAccountMutation(qc));

	return (
		<SettingsSection title={m.delete_section()}>
			<SettingsRow
				title={m.delete_row()}
				detail={m.delete_row_desc()}
				action={
					<Dialog>
						<DialogTrigger render={<Button variant="destructive-outline" size="sm" />}>
							{m.delete()}
						</DialogTrigger>
						<DialogPopup className="sm:max-w-md">
							<DialogHeader>
								<DialogTitle>{m.delete_confirm_title()}</DialogTitle>
								<DialogDescription>{m.delete_confirm_body()}</DialogDescription>
							</DialogHeader>
							<DialogFooter>
								<DialogClose render={<Button variant="ghost" />}>{m.cancel()}</DialogClose>
								<Button
									variant="destructive"
									loading={remove.isPending}
									onClick={() => remove.mutate()}
								>
									{m.delete_confirm()}
								</Button>
							</DialogFooter>
						</DialogPopup>
					</Dialog>
				}
			/>
		</SettingsSection>
	);
}
