import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import LoadingState from "~/components/LoadingState";
import PasswordRequirements from "~/components/PasswordRequirements";
import { useAuthentication } from "~/components/NavegacionUsuario";
import {
	deleteUser,
	sendEmailUpdateCode,
	updateUser,
	updateUserEmail,
	updateUserPassword,
} from "~/utils/api";
import { UserType } from "~/types/User";
import { useFocusError } from "~/hooks/useFocusError";
import { useBodyScrollLock } from "~/hooks/useBodyScrollLock";
import { validatePassword } from "~/utils/passwordValidation";

type AccountForm = {
	firstName: string;
	lastName: string;
	telefono: string;
};

const emptyForm: AccountForm = {
	firstName: "",
	lastName: "",
	telefono: "",
};

type PasswordForm = {
	oldPwd: string;
	newPwd: string;
	confirmPwd: string;
};

const emptyPasswordForm: PasswordForm = {
	oldPwd: "",
	newPwd: "",
	confirmPwd: "",
};


export function meta() {
	return [{ title: "Editar cuenta | Reservas Moreno" }];
}

export default function EditAccountRoute() {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const authQuery = useAuthentication();
	const [form, setForm] = useState<AccountForm>(emptyForm);
	const [email, setEmail] = useState("");
	const [emailCode, setEmailCode] = useState("");
	const [emailCodeSent, setEmailCodeSent] = useState(false);
	const [emailUpdated, setEmailUpdated] = useState(false);
	const [passwordForm, setPasswordForm] = useState<PasswordForm>(emptyPasswordForm);
	const [passwordTouched, setPasswordTouched] = useState<
		Partial<Record<keyof PasswordForm, boolean>>
	>({});
	const [passwordSubmitAttempt, setPasswordSubmitAttempt] = useState(0);
	const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
	useBodyScrollLock(isDeleteConfirmOpen);
	const passwordValidation = validatePassword(passwordForm.newPwd);
	const passwordErrors = {
		oldPwd: passwordForm.oldPwd ? undefined : "Ingresá tu contraseña actual.",
		newPwd: passwordValidation.isValid
			? undefined
			: "La contraseña todavía no cumple todos los requisitos.",
		confirmPwd:
			passwordForm.newPwd === passwordForm.confirmPwd
				? undefined
				: "Las contraseñas no coinciden.",
	};
	useFocusError(passwordErrors, passwordSubmitAttempt > 0, passwordSubmitAttempt, {
		oldPwd: "account-old-password",
		newPwd: "account-new-password",
		confirmPwd: "account-confirm-password",
	});

	useEffect(() => {
		if (!authQuery.data) return;
		setForm({
			firstName: authQuery.data.name,
			lastName: authQuery.data.lastName,
			telefono: authQuery.data.telefono,
		});
	}, [authQuery.data]);

	const mutation = useMutation({
		mutationFn: updateUser,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["auth-user"] });
			toast.success("Tu cuenta se actualizó correctamente");
		},
	});

	const deleteMutation = useMutation({
		mutationFn: deleteUser,
		onSuccess: () => {
			queryClient.setQueryData(["auth-user"], null);
			toast.success("Tu cuenta se eliminó correctamente");
			navigate("/");
		},
	});

	const passwordMutation = useMutation({
		mutationFn: updateUserPassword,
		meta: { silent: true },
		onSuccess: () => {
			setPasswordForm(emptyPasswordForm);
			setPasswordTouched({});
			toast.success("Tu contraseña se actualizó correctamente");
		},
		onError: (error) => {
			toast.error(
				error instanceof Error
					? error.message
					: "No se pudo actualizar la contraseña.",
			);
		},
	});

	const sendEmailCodeMutation = useMutation({
		mutationFn: sendEmailUpdateCode,
		meta: { silent: true },
		onSuccess: () => {
			setEmailCode("");
			setEmailCodeSent(true);
			toast.success("Código enviado. Revisá tu email.");
		},
		onError: (error) => {
			toast.error(error instanceof Error ? error.message : "No se pudo enviar el código.");
		},
	});

	const changeEmailMutation = useMutation({
		mutationFn: ({ email: nextEmail, code }: { email: string; code: string }) =>
			updateUserEmail(nextEmail, code),
		meta: { silent: true },
		onSuccess: async () => {
			setEmailUpdated(true);
			setEmailCodeSent(false);
			setEmailCode("");
			await queryClient.invalidateQueries({ queryKey: ["auth-user"] });
			toast.success("Tu correo electrónico se actualizó correctamente.");
		},
		onError: (error) => {
			toast.error(error instanceof Error ? error.message : "No se pudo actualizar el correo electrónico.");
		},
	});

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		mutation.mutate(form);
	}

	function handleSendEmailCode(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		sendEmailCodeMutation.mutate(email.trim());
	}

	function handleChangeEmail(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		changeEmailMutation.mutate({ email: email.trim(), code: emailCode.trim() });
	}

	function updateEmail(value: string) {
		setEmail(value);
		setEmailCode("");
		setEmailCodeSent(false);
		setEmailUpdated(false);
	}

	function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setPasswordSubmitAttempt((current) => current + 1);
		setPasswordTouched({ oldPwd: true, newPwd: true, confirmPwd: true });
		if (
			!passwordForm.oldPwd ||
			!passwordValidation.isValid ||
			passwordForm.newPwd !== passwordForm.confirmPwd
		) {
			return;
		}
		passwordMutation.mutate({
			oldPwd: passwordForm.oldPwd,
			newPwd: passwordForm.newPwd,
		});
	}

	function updatePasswordField(field: keyof PasswordForm, value: string) {
		setPasswordForm((current) => ({ ...current, [field]: value }));
		setPasswordTouched((current) => ({ ...current, [field]: true }));
	}

	return (
		<main className="min-h-screen bg-[#f6f4ee] px-5 py-6 text-[#202722] md:px-8">
			<section className="mx-auto grid max-w-6xl gap-12 px-0 py-10 md:grid-cols-[.8fr_1fr] md:px-8 md:py-20">
				<div className="pt-4">
					<p className="mb-4 text-[11px] font-bold uppercase tracking-[.13em] text-[#e28b68]">
						Reservas Moreno
					</p>
					<h1 className="font-serif text-5xl font-normal leading-none tracking-[-.05em] text-[#385347]">
						Editá tus datos
						<br />
						de cuenta.
					</h1>
					<p className="mt-6 max-w-sm leading-7 text-[#68716a]">
						Mantené actualizada tu información personal y de contacto.
					</p>
				</div>

				<div className="rounded-md border border-[#e0ded5] bg-[#fffdf9] p-6 shadow-[0_18px_45px_rgba(56,83,71,.07)] md:p-8">
					<h2 className="font-serif text-3xl font-normal text-[#385347]">Editar cuenta</h2>
					<p className="mt-2 text-sm text-[#68716a]">
						Actualizá tus datos personales y de contacto.
					</p>

					{authQuery.isPending ? (
						<LoadingState
							variant="inline"
							label="Cargando tus datos..."
							className="mt-8"
						/>
					) : authQuery.isError ? (
						<div className="mt-8">
							<p className="text-sm text-[#b74f3d]">
								No se pudieron cargar los datos de tu cuenta.
							</p>
							<button
								type="button"
								onClick={() => void authQuery.refetch()}
								className="ui-button ui-button-sm mt-4"
							>
								Intentar de nuevo
							</button>
						</div>
					) : !authQuery.data ? (
						<div className="mt-8">
							<p className="text-sm text-[#68716a]">
								Iniciá sesión para editar los datos de tu cuenta.
							</p>
							<Link to="/login" className="ui-button ui-button-md mt-4">
								Iniciar sesión
							</Link>
						</div>
					) : (
						<>
							<form onSubmit={handleSubmit} className="mt-8 space-y-5">
								<div className="grid gap-5 sm:grid-cols-2">
									<label className="block text-sm text-[#385347]" htmlFor="account-first-name">
										<span className="mb-1.5 block font-semibold">Nombre</span>
										<input
											id="account-first-name"
											className={"text-field"}
											name="firstName"
											autoComplete="given-name"
											required
											value={form.firstName}
											onChange={(event) =>
												setForm((current) => ({ ...current, firstName: event.target.value }))
											}
											disabled={mutation.isPending}
										/>
									</label>
									<label className="block text-sm text-[#385347]" htmlFor="account-last-name">
										<span className="mb-1.5 block font-semibold">Apellido</span>
										<input
											id="account-last-name"
											className={"text-field"}
											name="lastName"
											autoComplete="family-name"
											required
											value={form.lastName}
											onChange={(event) =>
												setForm((current) => ({ ...current, lastName: event.target.value }))
											}
											disabled={mutation.isPending}
										/>
									</label>
								</div>

								<label className="block text-sm text-[#385347]" htmlFor="account-phone">
									<span className="mb-1.5 block font-semibold">Teléfono</span>
									<input
										id="account-phone"
										className={"text-field"}
										name="telefono"
										type="tel"
										autoComplete="tel"
										required
										value={form.telefono}
										onChange={(event) =>
											setForm((current) => ({ ...current, telefono: event.target.value }))
										}
										disabled={mutation.isPending}
									/>
								</label>

								<div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
									<Link to="/" className="ui-button ui-button-md">
										Cancelar
									</Link>
									<button
										type="submit"
										disabled={mutation.isPending}
										className="ui-button ui-button-md border-[#385347] bg-[#385347] text-white hover:border-[#2c4238] hover:bg-[#2c4238] hover:text-white"
									>
										{mutation.isPending ? "Guardando..." : "Guardar cambios"}
									</button>
								</div>
							</form>

							<section className="mt-10 border-t border-[#e0ded5] pt-6">
								<h3 className="font-serif text-2xl font-normal text-[#385347]">
									Actualizar correo electrónico
								</h3>
								<p className="mt-2 text-sm leading-6 text-[#68716a]">
									Tu correo actual es <strong>{authQuery.data.email}</strong>. Para cambiarlo, verificá el nuevo correo con el código que te enviaremos.
								</p>
								{emailUpdated ? (
									<p role="status" className="mt-5 rounded-md border border-[#c6d8c8] bg-[#f0f7f0] px-4 py-3 text-sm font-medium text-[#385347]">
										Tu correo electrónico se actualizó correctamente a {email}.
									</p>
								) : (
									<form onSubmit={emailCodeSent ? handleChangeEmail : handleSendEmailCode} className="mt-5 space-y-4">
										<label className="block text-sm text-[#385347]" htmlFor="account-new-email">
											<span className="mb-1.5 block font-semibold">Nuevo correo electrónico</span>
											<input
												id="account-new-email"
												className="text-field"
												name="newEmail"
												type="email"
												autoComplete="email"
												required
												value={email}
												onChange={(event) => updateEmail(event.target.value)}
												disabled={sendEmailCodeMutation.isPending || changeEmailMutation.isPending}
											/>
										</label>
										{emailCodeSent && (
											<label className="block text-sm text-[#385347]" htmlFor="account-email-code">
												<span className="mb-1.5 block font-semibold">Código de verificación</span>
												<input
													id="account-email-code"
													className="text-field"
													name="emailCode"
													type="text"
													autoComplete="one-time-code"
													required
													value={emailCode}
													onChange={(event) => setEmailCode(event.target.value)}
													disabled={changeEmailMutation.isPending}
												/>
											</label>
										)}
										<div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
											{emailCodeSent && (
												<button
													type="button"
													onClick={() => sendEmailCodeMutation.mutate(email.trim())}
													disabled={sendEmailCodeMutation.isPending || changeEmailMutation.isPending}
													className="ui-button ui-button-md"
												>
													{sendEmailCodeMutation.isPending ? "Enviando..." : "Reenviar código"}
												</button>
											)}
											<button
												type="submit"
												disabled={sendEmailCodeMutation.isPending || changeEmailMutation.isPending}
												className="ui-button ui-button-md border-[#385347] bg-[#385347] text-white hover:border-[#2c4238] hover:bg-[#2c4238] hover:text-white"
											>
												{sendEmailCodeMutation.isPending
													? "Enviando..."
													: changeEmailMutation.isPending
														? "Verificando..."
														: emailCodeSent
															? "Confirmar correo"
															: "Enviar código"}
											</button>
										</div>
									</form>
								)}
							</section>

							<section className="mt-10 border-t border-[#e0ded5] pt-6">
								<h3 className="font-serif text-2xl font-normal text-[#385347]">
									Cambiar contraseña
								</h3>
								<p className="mt-2 text-sm leading-6 text-[#68716a]">
									Ingresá tu contraseña actual y elegí una nueva.
								</p>
								<form
									onSubmit={handlePasswordSubmit}
									noValidate
									className="mt-5 space-y-4"
								>
									<label className="block text-sm text-[#385347]" htmlFor="account-old-password">
										<span className="mb-1.5 block font-semibold">Contraseña actual</span>
										<input
											id="account-old-password"
											className="text-field"
											type="password"
											autoComplete="current-password"
											required
											value={passwordForm.oldPwd}
											aria-invalid={Boolean(passwordTouched.oldPwd && !passwordForm.oldPwd)}
											onChange={(event) => updatePasswordField("oldPwd", event.target.value)}
											disabled={passwordMutation.isPending}
										/>
										{passwordTouched.oldPwd && !passwordForm.oldPwd && (
											<span className="mt-1 block text-sm text-[#b74f3d]">
												Ingresá tu contraseña actual.
											</span>
										)}
									</label>

									<div className="block text-sm text-[#385347]">
										<label className="mb-1.5 block font-semibold" htmlFor="account-new-password">
											Nueva contraseña
										</label>
										<input
											id="account-new-password"
											className="text-field"
											type="password"
											autoComplete="new-password"
											required
											value={passwordForm.newPwd}
											aria-invalid={Boolean(passwordTouched.newPwd && !passwordValidation.isValid)}
											aria-describedby={passwordForm.newPwd ? "account-password-requirements" : undefined}
											onChange={(event) => updatePasswordField("newPwd", event.target.value)}
											disabled={passwordMutation.isPending}
										/>
										{passwordTouched.newPwd && !passwordValidation.isValid && (
											<span className="mt-1 block text-sm text-[#b74f3d]">
												La contraseña todavía no cumple todos los requisitos.
											</span>
										)}
										<PasswordRequirements
											id="account-password-requirements"
											password={passwordForm.newPwd}
										/>
									</div>

									<label className="block text-sm text-[#385347]" htmlFor="account-confirm-password">
										<span className="mb-1.5 block font-semibold">Confirmar nueva contraseña</span>
										<input
											id="account-confirm-password"
											className="text-field"
											type="password"
											autoComplete="new-password"
											required
											value={passwordForm.confirmPwd}
											aria-invalid={Boolean(
												passwordTouched.confirmPwd &&
													passwordForm.newPwd !== passwordForm.confirmPwd,
											)}
											onChange={(event) => updatePasswordField("confirmPwd", event.target.value)}
											disabled={passwordMutation.isPending}
										/>
										{passwordTouched.confirmPwd &&
											passwordForm.newPwd !== passwordForm.confirmPwd && (
												<span className="mt-1 block text-sm text-[#b74f3d]">
													Las contraseñas no coinciden.
												</span>
											)}
									</label>

									<div className="flex justify-end pt-1">
										<button
											type="submit"
											disabled={passwordMutation.isPending}
											className="ui-button ui-button-md border-[#385347] bg-[#385347] text-white hover:border-[#2c4238] hover:bg-[#2c4238] hover:text-white"
										>
											{passwordMutation.isPending ? "Actualizando..." : "Actualizar contraseña"}
										</button>
									</div>
								</form>
							</section>

							{
								authQuery.data.usertype != UserType.Admin &&
								<>
									<section className="mt-10 border-t border-[#e0ded5] pt-6">
										<h3 className="text-lg font-semibold text-red-800">Eliminar cuenta</h3>
										<p className="mt-2 text-sm leading-6 text-[#68716a]">
											Esta acción es permanente y no se puede deshacer. Se eliminará tu cuenta y
											cerrarás tu sesión.
										</p>
										<button
											type="button"
											onClick={() => setIsDeleteConfirmOpen(true)}
											disabled={mutation.isPending || deleteMutation.isPending}
											className="mt-4 rounded-md border px-4 py-2 text-sm font-semibold bg-red-700 border-red-700 transition hover:bg-red-800 text-white disabled:cursor-not-allowed disabled:opacity-60"
										>
											Eliminar cuenta
										</button>
									</section>
									{isDeleteConfirmOpen && (
										<div
											className="fixed inset-0 z-1600 flex items-center justify-center bg-black/50 px-4"
											onClick={(event) => {
												if (event.target === event.currentTarget && !deleteMutation.isPending) {
													setIsDeleteConfirmOpen(false);
												}
											}}
										>
											<section
												role="alertdialog"
												aria-modal="true"
												aria-labelledby="delete-account-title"
												aria-describedby="delete-account-description"
												className="w-full max-w-md rounded-md border border-[#e0ded5] bg-[#fffdf9] p-6 shadow-[0_18px_45px_rgba(56,83,71,.12)]"
											>
												<h3 id="delete-account-title" className="text-xl font-semibold text-[#202722]">
													¿Eliminar tu cuenta?
												</h3>
												<p id="delete-account-description" className="mt-3 text-sm leading-6 text-[#68716a]">
													Esta acción es permanente. ¿Confirmás que querés eliminar tu cuenta?
												</p>
												<div className="mt-6 flex flex-col-reverse justify-end gap-3 sm:flex-row">
													<button
														type="button"
														onClick={() => setIsDeleteConfirmOpen(false)}
														disabled={deleteMutation.isPending}
														className="ui-button ui-button-md"
													>
														Cancelar
													</button>
													<button
														type="button"
														onClick={() => { if (confirm("¿Eliminar cuenta?")) deleteMutation.mutate() }}
														disabled={deleteMutation.isPending}
														className="rounded-md border border-red-700 bg-red-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-red-800 hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
													>
														{deleteMutation.isPending ? "Eliminando..." : "Sí, eliminar cuenta"}
													</button>
												</div>
											</section>
										</div>
									)}
								</>
							}
						</>
					)}
				</div>
			</section>
		</main>
	);
}
