import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { UserSearchDto } from "~/types/User";
import { updateAdminUser, type UpdateUserInput } from "~/utils/api";
import { useBodyScrollLock } from "~/hooks/useBodyScrollLock";

type EditUserModalProps = {
	user: UserSearchDto | null;
	onClose: () => void;
};

export default function EditUserModal({ user, onClose }: EditUserModalProps) {
	const queryClient = useQueryClient();
	const [firstName, setFirstName] = useState("");
	const [lastName, setLastName] = useState("");
	const [email, setEmail] = useState("");
	const [telefono, setTelefono] = useState("");
	useBodyScrollLock(user !== null);

	const mutation = useMutation({
		mutationFn: ({ id, input }: { id: string; input: UpdateUserInput }) =>
			updateAdminUser(id, input),
		meta: { silent: true },
		onSuccess: async (_data, variables) => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
				queryClient.invalidateQueries({ queryKey: ["admin-user", variables.id] }),
				queryClient.invalidateQueries({ queryKey: ["admin-reservations"] }),
				queryClient.invalidateQueries({ queryKey: ["admin-reservation-search"] }),
			]);
			toast.success("Usuario actualizado correctamente");
			onClose();
		},
		onError: (error) => {
			toast.error(error instanceof Error ? error.message : "No se pudo actualizar el usuario");
		},
	});

	useEffect(() => {
		setFirstName(user?.name ?? "");
		setLastName(user?.lastName ?? "");
		setEmail(user?.email ?? "");
		setTelefono(user?.telefono ?? "");
	}, [user]);

	if (!user) return null;
	const selectedUser = user;

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		mutation.mutate({
			id: selectedUser.id,
			input: { firstName, lastName, telefono, email },
		});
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
				aria-labelledby="edit-user-title"
				className="w-full max-w-lg rounded-xl bg-[#fffdf9] p-6 shadow-xl"
			>
				<h2 id="edit-user-title" className="text-xl font-semibold text-[#202722]">
					Editar usuario
				</h2>
				<form onSubmit={submit} className="mt-5 space-y-4">
					<label className="block text-sm font-medium text-[#385347]">
						Nombre
						<input
							autoComplete="given-name"
							required
							value={firstName}
							onChange={(event) => setFirstName(event.target.value)}
							className="mt-1 w-full rounded-md border border-[#d8d5ca] bg-white px-3 py-2 text-[#202722]"
						/>
					</label>
					<label className="block text-sm font-medium text-[#385347]">
						Apellido
						<input
							autoComplete="family-name"
							required
							value={lastName}
							onChange={(event) => setLastName(event.target.value)}
							className="mt-1 w-full rounded-md border border-[#d8d5ca] bg-white px-3 py-2 text-[#202722]"
						/>
					</label>
					<label className="block text-sm font-medium text-[#385347]">
						Email
						<input
							type="email"
							autoComplete="email"
							required
							value={email}
							onChange={(event) => setEmail(event.target.value)}
							className="mt-1 w-full rounded-md border border-[#d8d5ca] bg-white px-3 py-2 text-[#202722]"
						/>
					</label>
					<label className="block text-sm font-medium text-[#385347]">
						Teléfono
						<input
							type="tel"
							autoComplete="tel"
							required
							value={telefono}
							onChange={(event) => setTelefono(event.target.value)}
							className="mt-1 w-full rounded-md border border-[#d8d5ca] bg-white px-3 py-2 text-[#202722]"
						/>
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
							{mutation.isPending ? "Guardando..." : "Guardar cambios"}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}
