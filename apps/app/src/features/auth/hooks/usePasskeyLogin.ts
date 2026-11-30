import { useMutation } from "@tanstack/react-query";
import { passkeyLogin, passkeyLoginFinish } from "#/features/auth/services/authApi";
import { getPasskeyAssertion, passkeyErrorMessage } from "#/features/auth/utils/webauthn";
import { toast } from "#/lib/toast";

export function usePasskeyLogin(onSuccess: () => void) {
	return useMutation({
		mutationFn: async () => {
			const ceremony = await passkeyLogin();
			const credential = await getPasskeyAssertion(ceremony.options);
			await passkeyLoginFinish(ceremony.flow_id, credential);
		},
		onSuccess,
		onError: (err: Error) => toast.error(passkeyErrorMessage(err)),
	});
}
