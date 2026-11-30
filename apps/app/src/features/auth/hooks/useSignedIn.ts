import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { safeRedirect } from "#/features/auth/utils/redirect";

export function useSignedIn(redirect?: string) {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	return async () => {
		queryClient.clear();
		await navigate({ href: safeRedirect(redirect) });
	};
}
