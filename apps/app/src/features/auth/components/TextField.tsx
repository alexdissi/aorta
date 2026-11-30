import type { AnyFieldApi } from "@tanstack/react-form";
import type { ComponentProps, ReactNode } from "react";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { FieldError, fieldErrorId, hasFieldError } from "./FieldError";

type TextFieldProps = { field: AnyFieldApi; label: ReactNode; aside?: ReactNode } & Omit<
	ComponentProps<typeof Input>,
	"value" | "onBlur" | "onChange"
>;

export function TextField({ field, label, aside, className, ...props }: TextFieldProps) {
	return (
		<div className="space-y-2">
			<div className="flex items-center justify-between">
				<Label htmlFor={field.name}>{label}</Label>
				{aside}
			</div>
			<Input
				id={field.name}
				name={field.name}
				value={field.state.value}
				onBlur={field.handleBlur}
				onChange={(e) => field.handleChange(e.target.value)}
				aria-invalid={hasFieldError(field)}
				aria-describedby={fieldErrorId(field)}
				size="lg"
				className={className}
				{...props}
			/>
			<FieldError field={field} />
		</div>
	);
}
