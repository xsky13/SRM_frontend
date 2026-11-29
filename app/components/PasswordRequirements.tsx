import { Check } from "lucide-react";
import { validatePassword } from "~/utils/passwordValidation";

export default function PasswordRequirements({
	password,
	id = "password-requirements",
}: {
	password: string;
	id?: string;
}) {
	if (!password) return null;

	const { rules } = validatePassword(password);

	return (
		<ul
			id={id}
			className="mt-3 space-y-1.5 text-sm"
			aria-label="Requisitos de contraseña"
		>
			{rules.map((rule) => (
				<li
					key={rule.id}
					className={`flex items-start gap-2 ${
						rule.valid ? "text-green-700" : "text-[#68716a]"
					}`}
				>
					<Check
						size={14}
						className={`mt-0.5 shrink-0 ${
							rule.valid ? "opacity-100" : "opacity-30"
						}`}
						aria-hidden="true"
					/>
					<span>
						<span className="font-semibold">
							{rule.valid ? "Cumplido" : "Pendiente"}:
						</span>{" "}
						{rule.label}
					</span>
				</li>
			))}
		</ul>
	);
}
