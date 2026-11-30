import { useMutation, useQueryClient } from "@tanstack/react-query";
import { passkeyAdd, passkeyAddFinish } from "#/features/account/services/accountApi";
import { accountKeys } from "#/features/account/services/accountQueries";
import { createPasskeyCredential, passkeyErrorMessage } from "#/features/auth/utils/webauthn";
import { toast } from "#/lib/toast";
import { m } from "#/paraglide/messages.js";

export function useAddPasskey() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: async () => {
			const ceremony = await passkeyAdd();
			const credential = await createPasskeyCredential(ceremony.options);
			await passkeyAddFinish(ceremony.flow_id, credential);
		},
		onSuccess: () => {
			void qc.invalidateQueries({ queryKey: accountKeys.all });
			toast.success(m.passkey_added());
		},
		onError: (err: Error) => toast.error(passkeyErrorMessage(err)),
	});
}
