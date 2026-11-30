import { m } from "#/paraglide/messages.js";

type JSONOptions<T> = T | { publicKey: T };

function publicKeyOf<T>(options: unknown): T {
	const value = options as JSONOptions<T>;
	return value && typeof value === "object" && "publicKey" in value
		? value.publicKey
		: (value as T);
}

export async function createPasskeyCredential(options: unknown): Promise<string> {
	const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(
		publicKeyOf<PublicKeyCredentialCreationOptionsJSON>(options),
	);
	const credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential;
	return JSON.stringify(credential.toJSON());
}

export async function getPasskeyAssertion(options: unknown): Promise<string> {
	const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(
		publicKeyOf<PublicKeyCredentialRequestOptionsJSON>(options),
	);
	const credential = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential;
	return JSON.stringify(credential.toJSON());
}

export function passkeyErrorMessage(error: Error): string {
	if (error.name === "NotAllowedError" || error.name === "AbortError") {
		return m.passkey_cancelled();
	}
	if (error.name === "InvalidStateError") return m.passkey_exists();
	return error.message;
}
