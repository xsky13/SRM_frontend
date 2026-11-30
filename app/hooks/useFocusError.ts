import { useEffect } from "react";

type FocusErrorInput = Record<string, unknown> | string | null | undefined;

export function useFocusError(
	errors: FocusErrorInput,
	enabled = true,
	attempt?: number,
	fieldIds: Record<string, string> = {},
) {
	const errorKey =
		typeof errors === "string"
			? errors
			: errors
				? Object.entries(errors).find(([, error]) => Boolean(error))?.[0]
				: undefined;
	const fieldId = errorKey ? fieldIds[errorKey] ?? errorKey : undefined;

	useEffect(() => {
		if (!enabled || !fieldId) return;

		const field = document.getElementById(fieldId);
		field?.scrollIntoView({ behavior: "smooth", block: "center" });
		field?.focus();
	}, [attempt, enabled, fieldId]);
}
