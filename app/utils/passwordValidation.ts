export function validatePassword(password: string) {
	const rules = [
		{ id: "min-length", label: "Debe tener al menos 8 caracteres.", valid: password.length >= 8 },
		{ id: "max-length", label: "Debe tener como máximo 20 caracteres.", valid: password.length <= 20 },
		{ id: "uppercase", label: "Debe incluir al menos una letra mayúscula.", valid: /\p{Lu}/u.test(password) },
		{ id: "lowercase", label: "Debe incluir al menos una letra minúscula.", valid: /\p{Ll}/u.test(password) },
		{ id: "number", label: "Debe incluir al menos un número.", valid: /\p{N}/u.test(password) },
		{ id: "special", label: "Debe incluir al menos un carácter especial.", valid: /[^\p{L}\p{N}\s]/u.test(password) },
		{ id: "no-spaces", label: "No puede contener espacios.", valid: !/\s/u.test(password) },
	];

	return { isValid: rules.every((rule) => rule.valid), rules };
}
