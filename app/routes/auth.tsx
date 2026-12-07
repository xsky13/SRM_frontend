import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "~/utils/api";
import { ApiError } from "~/types/ApiError";
import PasswordRequirements from "~/components/PasswordRequirements";
import { useFocusError } from "~/hooks/useFocusError";
import { validatePassword } from "~/utils/passwordValidation";

type AuthMode = "login" | "register";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[+]?[0-9\s-]{7,20}$/;

type FormValues = {
	firstName: string;
	lastName: string;
	telefono: string;
	email: string;
	pwd: string;
	confirmPwd: string;
	code: string;
};

const initialValues: FormValues = {
	firstName: "",
	lastName: "",
	telefono: "",
	email: "",
	pwd: "",
	confirmPwd: "",
	code: "",
};

function validate(
	values: FormValues,
	mode: AuthMode,
	passwordValidation: ReturnType<typeof validatePassword>,
	registrationStep: "details" | "code",
) {
	const errors: Partial<Record<keyof FormValues, string>> = {};
	if (mode === "register" && registrationStep === "details") {
		if (!values.firstName.trim() || values.firstName.trim().length < 2) errors.firstName = "Ingresá un nombre válido.";
		if (!values.lastName.trim() || values.lastName.trim().length < 2) errors.lastName = "Ingresá un apellido válido.";
		if (!phonePattern.test(values.telefono.trim())) errors.telefono = "Ingresá un teléfono válido.";
	}
	if (!emailPattern.test(values.email.trim())) errors.email = "Ingresá un email válido.";
	if (mode === "register" && registrationStep === "details" && !passwordValidation.isValid) {
		errors.pwd = "La contraseña todavía no cumple todos los requisitos.";
	} else if (mode === "login" && values.pwd.length < 8) {
		errors.pwd = "La contraseña debe tener al menos 8 caracteres.";
	}
	if (mode === "register" && registrationStep === "details" && values.pwd !== values.confirmPwd) errors.confirmPwd = "Las contraseñas no coinciden.";
	if (mode === "register" && registrationStep === "code" && !values.code.trim()) errors.code = "Ingresá el código que recibiste por email.";
	return errors;
}

export function meta() {
	return [{ title: "Cuenta | Reservas Moreno" }];
}

export default function AuthPage({ mode }: { mode: AuthMode }) {
	const navigate = useNavigate();
	const location = useLocation();
	const queryClient = useQueryClient();
	const [values, setValues] = useState(initialValues);
	const [touched, setTouched] = useState<Partial<Record<keyof FormValues, boolean>>>({});
	const [submitAttempt, setSubmitAttempt] = useState(0);
	const [registrationStep, setRegistrationStep] = useState<"details" | "code">("details");
	const verificationEmail = values.email.trim();
	const reservationsQuery = useQuery<boolean>({
		queryKey: ["user-reservations", verificationEmail],
		queryFn: async () =>
			(await api.get<boolean>("/api/user/has-reservations", {
				params: { email: verificationEmail },
			})).data,
		enabled: mode === "register" && registrationStep === "code" && verificationEmail.length > 0,
	});
	const passwordValidation = validatePassword(values.pwd);
	const errors = validate(values, mode, passwordValidation, registrationStep);
	useFocusError(errors, submitAttempt > 0, submitAttempt);
	const navigationState = location.state as {
		returnTo?: unknown;
		reservation?: unknown;
	} | null;
	const returnTo = navigationState?.returnTo;
	// const destination = typeof returnTo === "string" && returnTo.startsWith("/") ? returnTo : "/";
	const destination = "/";
	const sendCodeMutation = useMutation({
		mutationFn: async () =>
			api.post("/api/user/register/send-code", { 
				Email: values.email.trim(),
				CheckEmailFirst: true
			}),
		meta: { silent: true },
		onSuccess: () => {
			setRegistrationStep("code");
			setValues((current) => ({ ...current, code: "" }));
			setTouched((current) => ({ ...current, code: false }));
			toast.success("Código enviado. Revisá tu email.");
		},
		onError: (error) => {
			toast.error(error instanceof ApiError ? error.message : "No se pudo enviar el código")
		},
	});
	const mutation = useMutation({
		mutationFn: async () => {
			if (mode === "register") {
				return api.post("/api/user/register", {
					FirstName: values.firstName.trim(), LastName: values.lastName.trim(),
					Telefono: values.telefono.trim(), Email: values.email.trim(), Pwd: values.pwd,
					Code: values.code.trim(),
				});
			}
			return api.post("/api/user/login", { Email: values.email.trim(), Pwd: values.pwd });
		},
		meta: { silent: true },
		onSuccess: async (response) => {
			await queryClient.invalidateQueries({ queryKey: ["auth-user"] });
			toast.success(mode === "register" ? "Cuenta creada correctamente" : "Sesión iniciada");
			navigate(destination, {
				state: navigationState?.reservation
					? { reservation: navigationState.reservation }
					: undefined,
			});
		},
		onError: (error) => {
			toast.error(error instanceof ApiError ? error.message : "No se pudo completar la operación")
		},
	});

	function updateField(field: keyof FormValues, value: string) {
		setValues((current) => ({ ...current, [field]: value }));
		setTouched((current) => ({ ...current, [field]: true }));
	}

	function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSubmitAttempt((current) => current + 1);
		if (mode === "register" && registrationStep === "details") {
			setTouched({ firstName: true, lastName: true, telefono: true, email: true, pwd: true, confirmPwd: true });
		} else if (mode === "register") {
			setTouched({ code: true });
		} else {
			setTouched({ email: true, pwd: true });
		}
		if (Object.keys(errors).length > 0) return;
		if (mode === "register" && registrationStep === "details") {
			sendCodeMutation.mutate();
			return;
		}
		mutation.mutate();
	}

	const field = (name: keyof FormValues, label: string, type = "text", required = true) => {
		const error = touched[name] ? errors[name] : undefined;
		const showPasswordRequirements =
			name === "pwd" && mode === "register" && values.pwd.length > 0;
		const describedBy = [
			error ? `${name}-error` : null,
			showPasswordRequirements ? "password-requirements" : null,
		]
			.filter(Boolean)
			.join(" ") || undefined;

		return (
			<div className="block text-sm text-[#385347]">
				<label htmlFor={name} className="mb-1.5 block font-semibold">{label}</label>
				<input
					id={name}
					className="w-full rounded-md border border-[#d3d0c6] bg-[#fffdf9] px-3 py-2.5 text-[#202722] outline-none transition focus:border-[#e28b68]"
					type={type}
					name={name}
					value={values[name]}
					required={required}
					aria-invalid={Boolean(error)}
					aria-describedby={describedBy}
					autoComplete={name === "pwd" ? "new-password" : name === "code" ? "one-time-code" : name}
					disabled={mutation.isPending || sendCodeMutation.isPending}
					onChange={(event) => updateField(name, event.target.value)}
				/>
				{error && (
					<p id={`${name}-error`} className="mt-1 text-sm text-[#b74f3d]">
						{error}
					</p>
				)}
				{showPasswordRequirements && (
					<PasswordRequirements password={values.pwd} />
				)}
			</div>
		);
	};

	return (
		<main className="min-h-screen bg-[#f6f4ee] text-[#202722]">
			<section className="mx-auto grid max-w-6xl gap-12 px-5 py-10 md:grid-cols-[.8fr_1fr] md:px-8 md:py-20">
				<div className="pt-4"><p className="mb-4 text-[11px] font-bold uppercase tracking-[.13em] text-[#e28b68]">Reservas Moreno</p><h1 className="font-serif text-5xl font-normal leading-none tracking-[-.05em] text-[#385347]">{mode === "register" ? <>Tu próxima estadía<br />empieza acá.</> : <>Qué bueno<br />verte de nuevo.</>}</h1><p className="mt-6 max-w-sm leading-7 text-[#68716a]">{mode === "register" ? "Creá tu cuenta para reservar departamentos cómodos en Libertador San Martín." : "Ingresá para continuar con tus reservas."}</p></div>
				<form onSubmit={submit} noValidate className="rounded-md border border-[#e0ded5] bg-[#fffdf9] p-6 shadow-[0_18px_45px_rgba(56,83,71,.07)] md:p-8">
					<h2 className="font-serif text-3xl font-normal text-[#385347]">
						{mode === "register" ? registrationStep === "details" ? "Crear cuenta" : "Verificá tu email" : "Iniciar sesión"}
					</h2>
					<div className="mt-6 space-y-4">
						{mode === "register" && registrationStep === "details" && (
							<>
								<div className="grid gap-4 sm:grid-cols-2">{field("firstName", "Nombre")} {field("lastName", "Apellido")}</div>
								{field("telefono", "Teléfono", "tel")}
								{field("email", "Email", "email")}
								{field("pwd", "Contraseña", "password")}
								{field("confirmPwd", "Repetir contraseña", "password")}
							</>
						)}
						{mode === "login" && (
							<>
								{field("email", "Email", "email")}
								{field("pwd", "Contraseña", "password")}
								<div className="text-right text-sm">
									<Link className="ui-text-link" to="/forgot-password">¿Olvidaste tu contraseña?</Link>
								</div>
							</>
						)}
						{mode === "register" && registrationStep === "code" && (
							<>
								<p className="text-sm leading-6 text-[#68716a]">
									Ingresá el código que enviamos a <strong>{values.email.trim()}</strong>.
								</p>
								{reservationsQuery.isPending && (
									<p role="status" className="text-sm text-[#68716a]">
										Comprobando si hay reservas asociadas a este email...
									</p>
								)}
								{reservationsQuery.data === true && (
									<p role="status" className="rounded-md bg-[#edf2eb] p-3 text-sm leading-6 text-[#385347]">
										Encontramos reservas asociadas a <strong>{verificationEmail}</strong>. Cuando completes el registro, se vincularán a la nueva cuenta que estás creando.
									</p>
								)}
								{reservationsQuery.isError && (
									<p role="alert" className="text-sm text-[#b74f3d]">
										No se pudo comprobar si hay reservas asociadas a este email.
									</p>
								)}
								{field("code", "Código de verificación")}
								<div className="flex flex-wrap items-center justify-between gap-3 text-sm">
									<button
										type="button"
										className="ui-text-link"
										onClick={() => {
											setRegistrationStep("details");
											setValues((current) => ({ ...current, code: "" }));
											setTouched({});
										}}
										disabled={mutation.isPending || sendCodeMutation.isPending}
									>
										Cambiar datos
									</button>
									<button
										type="button"
										className="cursor-pointer ui-text-link"
										onClick={() => sendCodeMutation.mutate()}
										disabled={mutation.isPending || sendCodeMutation.isPending}
									>
										{sendCodeMutation.isPending ? "Enviando código..." : "Reenviar código"}
									</button>
								</div>
							</>
						)}
					</div>
					<button
						className="ui-button ui-button-block ui-button-md mt-7 bg-[#385347] text-[#fffdf9]"
						type="submit"
						disabled={mutation.isPending || sendCodeMutation.isPending}
					>
						{sendCodeMutation.isPending
							? "Enviando código..."
							: mutation.isPending
								? "Procesando..."
								: mode === "register" && registrationStep === "details"
									? "Continuar"
									: mode === "register"
										? "Crear cuenta"
										: "Iniciar sesión"}
					</button>
					<p className="mt-5 text-center text-sm text-[#68716a]">{mode === "register" ? "¿Ya tenés una cuenta? " : "¿Todavía no tenés cuenta? "}<Link className="ui-text-link" to={mode === "register" ? "/login" : "/register"}>{mode === "register" ? "Iniciá sesión" : "Registrate"}</Link></p>
				</form>
			</section>
		</main>
	);
}