import google from "#/assets/google.svg";
import { Button } from "#/components/ui/button";
import { GOOGLE_START_URL } from "#/features/auth/services/authApi";
import { m } from "#/paraglide/messages.js";

export function GoogleButton({ disabled }: { disabled?: boolean }) {
	return (
		<Button
			variant="outline"
			size="lg"
			className="w-full"
			disabled={disabled}
			render={<a href={GOOGLE_START_URL} aria-label={m.continue_google()} />}
		>
			<img src={google} alt="" className="size-5" />
			Google
		</Button>
	);
}
