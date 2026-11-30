import type { AnyFieldApi } from "@tanstack/react-form";

export function fieldErrorId(field: AnyFieldApi): string {
	return `${field.name}-error`;
}

export function hasFieldError(field: AnyFieldApi): boolean {
	const { meta } = field.state;
	if (meta.errors.length === 0) return false;
	if (meta.errorMap.onSubmit) return true;
	if (!meta.isTouched) return false;
	const empty = field.state.value === "" || field.state.value === undefined;
	return !empty || field.form.state.submissionAttempts > 0;
}

export function FieldError({ field }: { field: AnyFieldApi }) {
	if (!hasFieldError(field)) return null;
	const messages = field.state.meta.errors.map((err: unknown) =>
		err && typeof err === "object" && "message" in err
			? String((err as { message: unknown }).message)
			: String(err),
	);
	const message = [...new Set(messages)].join(", ");
	return (
		<p
			id={fieldErrorId(field)}
			className="fade-in slide-in-from-top-1 animate-in text-destructive text-xs duration-200"
		>
			{message}
		</p>
	);
}
