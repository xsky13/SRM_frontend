import { useEffect, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import type { UserSearchDto } from "~/types/User";
import PasswordRequirements from "~/components/PasswordRequirements";
import { updateAdminUserPassword } from "~/utils/api";
import { validatePassword } from "~/utils/passwordValidation";
import { useBodyScrollLock } from "~/hooks/useBodyScrollLock";

type ChangeAdminUserPasswordModalProps = {
	user: Pick<UserSearchDto, "id" | "email"> | null;
	onClose: () => void;
};

export default function ChangeAdminUserPasswordModal({
	user,
	onClose,
}: ChangeAdminUserPasswordModalProps) {
	const [newPwd, setNewPwd] = useState("");
	const [confirmPwd, setConfirmPwd] = useState("");
	const [submitAttempt, setSubmitAttempt] = useState(false);
	useBodyScrollLock(user !== null);
	const passwordValidation = validatePassword(newPwd);

	const mutation = useMutation({
		mutationFn: ({ id, newPwd }: { id: string; newPwd: string }) =>
			updateAdminUserPassword(id, newPwd),
		meta: { silent: true },
		onSuccess: () => {
			toast.success("La contraseña del usuario se actualizó correctamente.");
			onClose();
		},
		onError: (error) => {
			toast.error(
				error instanceof Error
					? error.message
					: "No se pudo actualizar la contraseña.",
			);
		},
	});

	useEffect(() => {
		setNewPwd("");
		setConfirmPwd("");
		setSubmitAttempt(false);
	}, [user?.id]);

	if (!user) return null;
	const selectedUser = user;

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSubmitAttempt(true);
		if (!passwordValidation.isValid || newPwd !== confirmPwd) return;
		if (!window.confirm(`¿Confirmás el cambio de contraseña para ${selectedUser.email}?`)) return;
		mutation.mutate({ id: selectedUser.id, newPwd });
	}

	return (
		<div
			className="fixed inset-0 z-[1600] flex items-center justify-center bg-black/50 px-4"
			onClick={(event) => {
				if (event.target === event.currentTarget && !mutation.isPending) onClose();
			}}
		>
			<section
				role="dialog"
				aria-modal="true"
				aria-labelledby="change-admin-user-password-title"
				className="w-full max-w-lg rounded-xl bg-[#fffdf9] p-6 shadow-xl"
			>
				<h2
					id="change-admin-user-password-title"
					className="text-xl font-semibold text-[#202722]"
				>
					Cambiar contraseña
				</h2>
				<p className="mt-1 text-sm text-[#68716a]">{selectedUser.email}</p>
				<p
					role="alert"
					className="mt-4 rounded-md border border-[#e7b5a9] bg-[#fff1ed] p-3 text-sm leading-6 text-[#8f3428]"
				>
					Esta acción reemplaza la contraseña actual del usuario. Asegurate de tener autorización antes de continuar.
				</p>
				<form onSubmit={submit} noValidate className="mt-5 space-y-4">
					<div className="block text-sm font-medium text-[#385347]">
						<label htmlFor="admin-user-new-password">Nueva contraseña</label>
						<input
							id="admin-user-new-password"
							type="password"
							autoComplete="new-password"
							required
							value={newPwd}
							onChange={(event) => setNewPwd(event.target.value)}
							disabled={mutation.isPending}
							aria-invalid={submitAttempt && !passwordValidation.isValid}
							aria-describedby={newPwd ? "admin-user-password-requirements" : undefined}
							className="mt-1 w-full rounded-md border border-[#d8d5ca] bg-white px-3 py-2 text-[#202722]"
						/>
						{submitAttempt && !passwordValidation.isValid && (
							<span className="mt-1 block text-sm text-[#b74f3d]">
								La contraseña todavía no cumple todos los requisitos.
							</span>
						)}
						<PasswordRequirements
							id="admin-user-password-requirements"
							password={newPwd}
						/>
					</div>

					<label className="block text-sm font-medium text-[#385347]">
						Confirmar nueva contraseña
						<input
							type="password"
							autoComplete="new-password"
							required
							value={confirmPwd}
							onChange={(event) => setConfirmPwd(event.target.value)}
							disabled={mutation.isPending}
							aria-invalid={submitAttempt && newPwd !== confirmPwd}
							className="mt-1 w-full rounded-md border border-[#d8d5ca] bg-white px-3 py-2 text-[#202722]"
						/>
						{submitAttempt && newPwd !== confirmPwd && (
							<span className="mt-1 block text-sm text-[#b74f3d]">
								Las contraseñas no coinciden.
							</span>
						)}
					</label>

					<div className="flex justify-end gap-3 pt-2">
						<button
							type="button"
							onClick={onClose}
							disabled={mutation.isPending}
							className="rounded-lg border border-[#d8d5cd] px-4 py-2 text-sm font-medium text-[#424a44] transition hover:bg-[#f1efe9] disabled:cursor-not-allowed disabled:opacity-60"
						>
							Cancelar
						</button>
						<button
							type="submit"
							disabled={mutation.isPending}
							className="rounded-lg bg-[#385347] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#2c4238] disabled:cursor-not-allowed disabled:opacity-60"
						>
							{mutation.isPending ? "Guardando..." : "Actualizar contraseña"}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}
