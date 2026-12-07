import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "~/utils/api";
import { ApiError } from "~/types/ApiError";
import PasswordRequirements from "~/components/PasswordRequirements";
import { useFocusError } from "~/hooks/useFocusError";
import { validatePassword } from "~/utils/passwordValidation";

type RecoveryValues = {
	email: string;
	code: string;
	pwd: string;
	confirmPwd: string;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const initialValues: RecoveryValues = { email: "", code: "", pwd: "", confirmPwd: "" };

export function meta() {
	return [{ title: "Restablecer contraseña | Reservas Moreno" }];
}

export default function ForgotPasswordRoute() {
	const navigate = useNavigate();
	const [values, setValues] = useState(initialValues);
	const [step, setStep] = useState<"email" | "code" | "password">("email");
	const [touched, setTouched] = useState<Partial<Record<keyof RecoveryValues, boolean>>>({});
	const [submitAttempt, setSubmitAttempt] = useState(0);
	const passwordValidation = validatePassword(values.pwd);
	const errors: Partial<Record<keyof RecoveryValues, string>> = {};

	if (step === "email" && !emailPattern.test(values.email.trim())) errors.email = "Ingresá un email válido.";
	if (step === "code" && !values.code.trim()) errors.code = "Ingresá el código que recibiste por email.";
	if (step === "password") {
		if (!passwordValidation.isValid) errors.pwd = "La contraseña todavía no cumple todos los requisitos.";
		if (values.pwd !== values.confirmPwd) errors.confirmPwd = "Las contraseñas no coinciden.";
	}
	useFocusError(errors, submitAttempt > 0, submitAttempt);

	const sendCodeMutation = useMutation({
		mutationFn: async () => api.post("/api/user/password/forgot", { Email: values.email.trim() }),
		meta: { silent: true },
		onSuccess: () => {
			setStep("code");
			setValues((current) => ({ ...current, code: "" }));
			setTouched((current) => ({ ...current, code: false }));
			toast.success("Si existe una cuenta asociada, recibirás un código en tu email.");
		},
		onError: (error) => {
			toast.error(error instanceof ApiError ? error.message : "No se pudo enviar el código.");
		},
	});

	const validateCodeMutation = useMutation({
		mutationFn: async () =>
			api.post("/api/user/password/validate-code", {
				Email: values.email.trim(),
				Code: values.code.trim(),
			}),
		meta: { silent: true },
		onSuccess: () => {
			setStep("password");
			setTouched({});
		},
		onError: (error) => {
			toast.error(error instanceof ApiError ? error.message : "El código es inválido o venció.");
		},
	});

	const resetPasswordMutation = useMutation({
		mutationFn: async () =>
			api.post("/api/user/password/reset", {
				Email: values.email.trim(),
				Code: values.code.trim(),
				NewPwd: values.pwd,
			}),
		meta: { silent: true },
		onSuccess: () => {
			toast.success("Contraseña restablecida. Ya podés iniciar sesión.");
			navigate("/login", { replace: true });
		},
		onError: (error) => {
			toast.error(error instanceof ApiError ? error.message : "No se pudo restablecer la contraseña.");
		},
	});

	const isPending = sendCodeMutation.isPending || validateCodeMutation.isPending || resetPasswordMutation.isPending;

	function updateField(field: keyof RecoveryValues, value: string) {
		setValues((current) => ({ ...current, [field]: value }));
		setTouched((current) => ({ ...current, [field]: true }));
	}

	function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSubmitAttempt((current) => current + 1);
		setTouched(step === "email"
			? { email: true }
			: step === "code"
				? { code: true }
				: { pwd: true, confirmPwd: true });
		if (Object.keys(errors).length > 0) return;

		if (step === "email") sendCodeMutation.mutate();
		else if (step === "code") validateCodeMutation.mutate();
		else resetPasswordMutation.mutate();
	}

	function field(name: keyof RecoveryValues, label: string, type = "text") {
		const error = touched[name] ? errors[name] : undefined;
		const showPasswordRequirements = name === "pwd" && values.pwd.length > 0;
		const describedBy = [
			error ? `${name}-error` : null,
			showPasswordRequirements ? "password-requirements" : null,
		].filter(Boolean).join(" ") || undefined;

		return (
			<div className="block text-sm text-[#385347]">
				<label htmlFor={name} className="mb-1.5 block font-semibold">{label}</label>
				<input
					id={name}
					className="w-full rounded-md border border-[#d3d0c6] bg-[#fffdf9] px-3 py-2.5 text-[#202722] outline-none transition focus:border-[#e28b68]"
					type={type}
					name={name}
					value={values[name]}
					required
					aria-invalid={Boolean(error)}
					aria-describedby={describedBy}
					autoComplete={
						name === "pwd" ? "new-password"
							: name === "code" ? "one-time-code"
								: name
					}
					disabled={isPending}
					onChange={(event) => updateField(name, event.target.value)}
				/>
				{error && <p id={`${name}-error`} className="mt-1 text-sm text-[#b74f3d]">{error}</p>}
				{showPasswordRequirements && <PasswordRequirements password={values.pwd} />}
			</div>
		);
	}

	return (
		<main className="min-h-screen bg-[#f6f4ee] text-[#202722]">
			<section className="mx-auto grid max-w-6xl gap-12 px-5 py-10 md:grid-cols-[.8fr_1fr] md:px-8 md:py-20">
				<div className="pt-4">
					<p className="mb-4 text-[11px] font-bold uppercase tracking-[.13em] text-[#e28b68]">Reservas Moreno</p>
					<h1 className="font-serif text-5xl font-normal leading-none tracking-[-.05em] text-[#385347]">
						Recuperá tu<br />contraseña.
					</h1>
					<p className="mt-6 max-w-sm leading-7 text-[#68716a]">
						Te enviaremos un código de verificación para que puedas elegir una contraseña nueva.
					</p>
				</div>
				<form onSubmit={submit} noValidate className="rounded-md border border-[#e0ded5] bg-[#fffdf9] p-6 shadow-[0_18px_45px_rgba(56,83,71,.07)] md:p-8">
					<h2 className="font-serif text-3xl font-normal text-[#385347]">
						{step === "email" ? "¿Olvidaste tu contraseña?" : step === "code" ? "Verificá tu email" : "Elegí una contraseña nueva"}
					</h2>
					<div className="mt-6 space-y-4">
						{step === "email" && field("email", "Email", "email")}
						{step === "code" && (
							<>
								<p className="text-sm leading-6 text-[#68716a]">
									Si hay una cuenta asociada a <strong>{values.email.trim()}</strong>, recibirás un código. Ingresalo para continuar.
								</p>
								{field("code", "Código de verificación")}
								<div className="flex flex-wrap items-center justify-between gap-3 text-sm">
									<button
										type="button"
										className="ui-text-link"
										onClick={() => {
											setStep("email");
											setValues((current) => ({ ...current, code: "" }));
											setTouched({});
										}}
										disabled={isPending}
									>
										Cambiar email
									</button>
									<button
										type="button"
										className="cursor-pointer ui-text-link"
										onClick={() => sendCodeMutation.mutate()}
										disabled={isPending}
									>
										{sendCodeMutation.isPending ? "Enviando código..." : "Reenviar código"}
									</button>
								</div>
							</>
						)}
						{step === "password" && (
							<>
								<p className="text-sm leading-6 text-[#68716a]">
									Código verificado para <strong>{values.email.trim()}</strong>. Elegí una contraseña nueva.
								</p>
								{field("pwd", "Nueva contraseña", "password")}
								{field("confirmPwd", "Repetir contraseña", "password")}
								<button
									type="button"
									className="ui-text-link text-sm"
									onClick={() => {
										setStep("code");
										setTouched({});
									}}
									disabled={isPending}
								>
									Usar otro código
								</button>
							</>
						)}
					</div>
					<button
						className="ui-button ui-button-block ui-button-md mt-7 bg-[#385347] text-[#fffdf9]"
						type="submit"
						disabled={isPending}
					>
						{sendCodeMutation.isPending
							? "Enviando código..."
							: validateCodeMutation.isPending
								? "Verificando código..."
							: resetPasswordMutation.isPending
								? "Restableciendo..."
								: step === "email"
									? "Enviar código"
									: step === "code"
										? "Verificar código"
										: "Restablecer contraseña"}
					</button>
					<p className="mt-5 text-center text-sm text-[#68716a]">
						<Link className="ui-text-link" to="/login">Volver a iniciar sesión</Link>
					</p>
				</form>
			</section>
		</main>
	);
}
