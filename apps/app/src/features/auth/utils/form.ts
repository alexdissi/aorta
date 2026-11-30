import type { FormEvent } from "react";

export const submitHandler = (form: { handleSubmit: () => unknown }) => (e: FormEvent) => {
	e.preventDefault();
	form.handleSubmit();
};
