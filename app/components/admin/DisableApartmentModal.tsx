import { Link } from "react-router";
import { useBodyScrollLock } from "~/hooks/useBodyScrollLock";
import type { DepartamentoData } from "~/models/Departamento";

type DisableApartmentModalProps = {
	apartment: DepartamentoData | null;
	isPending: boolean;
	onClose: () => void;
	onConfirm: () => void;
};

export default function DisableApartmentModal({
	apartment,
	isPending,
	onClose,
	onConfirm,
}: DisableApartmentModalProps) {
	const isOpen = apartment !== null;
	useBodyScrollLock(isOpen);

	if (!apartment) return null;

	const searchParams = new URLSearchParams({
		searchType: "apartment",
		filterType: "apartment",
		filterId: apartment.id,
		filterLabel: apartment.name,
		dateFilter: "future",
		page: "1",
		pageSize: "10",
	});

	return (
		<div
			className="fixed inset-0 z-[1600] flex items-center justify-center bg-black/50 px-4"
			onClick={(event) => {
				if (event.target === event.currentTarget && !isPending) onClose();
			}}
		>
			<section
				role="dialog"
				aria-modal="true"
				aria-labelledby="disable-apartment-title"
				className="w-full max-w-lg rounded-xl bg-[#fffdf9] p-6 shadow-xl"
			>
				<h2 id="disable-apartment-title" className="text-xl font-semibold text-[#202722]">
					Deshabilitar departamento
				</h2>
				<p className="mt-3 text-sm leading-6 text-[#505a53]">
					Al deshabilitar <strong>{apartment.name}</strong>, nadie podrá realizar nuevas reservas
					hasta que un administrador quite el bloqueo.
				</p>
				<p className="mt-3 text-sm leading-6 text-[#505a53]">
					Las reservas existentes pueden continuar normalmente. Si decidís cancelarlas, deberás
					contactar a cada titular de una reserva futura y coordinar su reembolso.
				</p>
				<Link
					to={`/admin/reservas?${searchParams.toString()}`}
					target="_blank"
					className="mt-3 inline-block text-sm font-semibold text-[#385347] underline underline-offset-2"
				>
					Ver reservas futuras de este departamento
				</Link>
				<div className="mt-6 flex justify-end gap-3">
					<button
						type="button"
						onClick={onClose}
						disabled={isPending}
						className="rounded-lg border border-[#d8d5cd] px-4 py-2 text-sm font-medium text-[#424a44] transition hover:bg-[#f1efe9] disabled:cursor-not-allowed disabled:opacity-60"
					>
						Cancelar
					</button>
					<button
						type="button"
						onClick={onConfirm}
						disabled={isPending}
						className="rounded-lg bg-[#385347] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#2c4238] disabled:cursor-not-allowed disabled:opacity-60"
					>
						{isPending ? "Deshabilitando..." : "Confirmar deshabilitación"}
					</button>
				</div>
			</section>
		</div>
	);
}
