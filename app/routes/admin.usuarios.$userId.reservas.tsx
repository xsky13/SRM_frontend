import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import { RESERVATION_STATE_LABEL } from "~/types/reservationState";
import { ReservationState } from "~/types/Reserva";
import {
	PaymentStatus,
	type PagedResponse,
	type PaymentDto,
	type ReservationDetail,
} from "~/types/ReservationDetail";
import LoadingState from "~/components/LoadingState";
import PaginationControls from "~/components/PaginationControls";
import AddPaymentModal from "~/components/admin/AddPaymentModal";
import CancelReservationModal from "~/components/admin/CancelReservationModal";
import ChangeAdminUserPasswordModal from "~/components/admin/ChangeAdminUserPasswordModal";
import EditUserModal from "~/components/admin/EditUserModal";
import ReservationSearchSelectionModal from "~/components/admin/ReservationSearchSelectionModal";
import {
	AdminReservationDateFilter,
	cancelReservationAdmin,
	getAdminReservationsByUser,
	getAdminUserById,
	resolveImageUrl,
	uncancelReservationAdmin,
} from "~/utils/api";
import {
	differenceInCalendarDays,
	formatDateOnly,
	isFutureDateOnly,
	isPastDateOnly,
	isWithin24HoursOfCheckIn,
	isBeforeReservationStart,
	parseDateOnly,
} from "~/utils/dateOnly";
import { statusColors } from "~/types/pills";

export function meta() {
	return [{ title: "Detalle del usuario | Administración | Reservas Moreno" }];
}

const RESERVATION_PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
const RESERVATION_STATE_FILTERS = [
	ReservationState.NotConfirmed,
	ReservationState.ConfirmedPaymentIncomplete,
	ReservationState.ConfirmedPaymentComplete,
	ReservationState.PaymentPending,
	ReservationState.Cancelled,
] as const;

type ReservationDateFilter = "all" | "past" | "future";
type ReservationStateFilter = "all" | (typeof RESERVATION_STATE_FILTERS)[number];

function isReservationDateFilter(value: string | null): value is ReservationDateFilter {
	return value === "all" || value === "past" || value === "future";
}

function getReservationStateFilter(value: string | null): ReservationStateFilter {
	if (value === null) return "all";
	const state = Number(value);
	return RESERVATION_STATE_FILTERS.find((validState) => validState === state) ?? "all";
}

function formatDate(value: string) {
	return formatDateOnly(value, {
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
	});
}

function formatCurrency(value: number) {
	return new Intl.NumberFormat("es-AR", {
		style: "currency",
		currency: "ARS",
		maximumFractionDigits: 0,
	}).format(value);
}

function formatPaymentDate(value: string) {
	return new Intl.DateTimeFormat("es-AR", {
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
	}).format(new Date(value));
}

function getPaymentsTotal(payments: PaymentDto[]) {
	return payments
		.filter((payment) => payment.paymentStatus === PaymentStatus.Approved)
		.reduce((total, payment) => total + payment.amount, 0);
}

function getPaymentStatusLabel(status: PaymentStatus) {
	const labels: Record<PaymentStatus, string> = {
		[PaymentStatus.Pending]: "pendiente",
		[PaymentStatus.Approved]: "aprobado",
		[PaymentStatus.InProcess]: "en proceso",
		[PaymentStatus.Rejected]: "rechazado",
		[PaymentStatus.Cancelled]: "cancelado",
		[PaymentStatus.Refunded]: "reembolsado",
		[PaymentStatus.ChargedBack]: "contracargo",
		[PaymentStatus.InMediation]: "en mediación",
	};

	return labels[status] ?? `Desconocido (${status})`;
}

function getReservationFullPrice(reservation: ReservationDetail) {
	const nights = Math.abs(
		differenceInCalendarDays(
			parseDateOnly(reservation.checkInDate),
			parseDateOnly(reservation.checkOutDate),
		),
	);

	return nights * (reservation.apartment?.price ?? 0);
}

function isReservationStartInFuture(value: string) {
	return !isBeforeReservationStart(value);
}

function getReservationStateLabel(state: ReservationState) {
	return RESERVATION_STATE_LABEL[state] ?? "Desconocido";
}

export default function AdminUsuarioReservasPage() {
	const { userId } = useParams();
	const queryClient = useQueryClient();
	const [searchParams, setSearchParams] = useSearchParams();
	const pageParam = Number(searchParams.get("page"));
	const pageNumber = Number.isSafeInteger(pageParam) && pageParam > 0 ? pageParam : 1;
	const pageSizeParam = Number(searchParams.get("pageSize"));
	const pageSize = RESERVATION_PAGE_SIZE_OPTIONS.includes(pageSizeParam) ? pageSizeParam : 10;
	const dateFilterParam = searchParams.get("dateFilter");
	const dateFilter = isReservationDateFilter(dateFilterParam) ? dateFilterParam : "all";
	const stateFilter = getReservationStateFilter(searchParams.get("state"));
	const includeDeleted = searchParams.get("includeDeleted") === "true";
	const apartmentId = searchParams.get("apartmentId");
	const apartmentLabel = searchParams.get("apartmentLabel");
	const apartmentFilter = apartmentId
		? { id: apartmentId, label: apartmentLabel || apartmentId }
		: null;
	const [isApartmentPickerOpen, setIsApartmentPickerOpen] = useState(false);
	const [selectedReservation, setSelectedReservation] = useState<ReservationDetail | null>(null);
	const [reservationToCancel, setReservationToCancel] = useState<ReservationDetail | null>(null);
	const [uncancelingReservationIds, setUncancelingReservationIds] = useState<Set<string>>(
		() => new Set(),
	);
	const [isEditUserModalOpen, setIsEditUserModalOpen] = useState(false);
	const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);
	function updateSearchParameters(
		updates: Record<string, string | number | null | undefined>,
		replace = false,
	) {
		setSearchParams(
			(current) => {
				const next = new URLSearchParams(current);
				for (const [key, value] of Object.entries(updates)) {
					if (value == null) {
						next.delete(key);
					} else {
						next.set(key, String(value));
					}
				}
				return next;
			},
			{ replace },
		);
	}

	const userQuery = useQuery({
		queryKey: ["admin-user", userId],
		queryFn: () => {
			if (!userId) throw new Error("No se indicó el usuario.");
			return getAdminUserById(userId);
		},
		enabled: Boolean(userId),
		meta: { silent: true },
	});
	const reservationsQuery = useQuery({
		queryKey: [
			"admin-reservations",
			"user",
			userId,
			pageNumber,
			pageSize,
			dateFilter,
			stateFilter,
			includeDeleted,
			apartmentFilter?.id,
		],
		queryFn: () => {
			if (!userId) throw new Error("No se indicó el usuario.");
			return getAdminReservationsByUser(
				userId,
				pageNumber,
				pageSize,
				dateFilter === "past"
					? AdminReservationDateFilter.Past
					: dateFilter === "future"
						? AdminReservationDateFilter.Future
						: AdminReservationDateFilter.None,
				stateFilter === "all" ? undefined : stateFilter,
				includeDeleted,
				apartmentFilter?.id,
			);
		},
		enabled: Boolean(userId && userQuery.data),
		meta: { silent: true },
	});
	const cancelMutation = useMutation({
		mutationFn: cancelReservationAdmin,
		meta: { silent: true },
		onSuccess: async () => {
			setReservationToCancel(null);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["admin-reservations"] }),
				queryClient.invalidateQueries({ queryKey: ["admin-reservation-search"] }),
				queryClient.invalidateQueries({ queryKey: ["my-reservations"] }),
				queryClient.invalidateQueries({ queryKey: ["reservation-detail"] }),
				queryClient.invalidateQueries({ queryKey: ["my-reservation-detail"] }),
			]);
			toast.success("Reserva cancelada correctamente");
		},
		onError: (error) => {
			toast.error(error instanceof Error ? error.message : "No se pudo cancelar la reserva");
		},
	});
	const uncancelMutation = useMutation({
		mutationFn: uncancelReservationAdmin,
		meta: { silent: true },
		onMutate: (reservationId) => {
			setUncancelingReservationIds((current) => new Set(current).add(reservationId));
		},
		onSuccess: async (updatedReservation) => {
			const replaceReservation = (
				page: PagedResponse<ReservationDetail> | undefined,
			) => page
				? {
					...page,
					data: page.data.map((reservation) =>
						reservation.reservationId === updatedReservation.reservationId
							? updatedReservation
							: reservation,
					),
				}
				: page;

			queryClient.setQueriesData<PagedResponse<ReservationDetail>>(
				{ queryKey: ["admin-reservations"] },
				replaceReservation,
			);
			queryClient.setQueriesData<PagedResponse<ReservationDetail>>(
				{ queryKey: ["admin-reservation-search"] },
				replaceReservation,
			);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["admin-reservations"] }),
				queryClient.invalidateQueries({ queryKey: ["admin-reservation-search"] }),
				queryClient.invalidateQueries({ queryKey: ["my-reservations"] }),
				queryClient.invalidateQueries({ queryKey: ["reservation-detail"] }),
				queryClient.invalidateQueries({ queryKey: ["my-reservation-detail"] }),
			]);
			toast.success("Reserva descancelada correctamente");
		},
		onError: async (error) => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["admin-reservations"] }),
				queryClient.invalidateQueries({ queryKey: ["admin-reservation-search"] }),
				queryClient.invalidateQueries({ queryKey: ["my-reservations"] }),
				queryClient.invalidateQueries({ queryKey: ["reservation-detail"] }),
				queryClient.invalidateQueries({ queryKey: ["my-reservation-detail"] }),
			]);
			toast.error(error instanceof Error ? error.message : "No se pudo descancelar la reserva");
		},
		onSettled: (_data, _error, reservationId) => {
			setUncancelingReservationIds((current) => {
				const next = new Set(current);
				next.delete(reservationId);
				return next;
			});
		},
	});
	const user = userQuery.data;
	const reservationsPage = reservationsQuery.data;

	if (userQuery.isPending) {
		return <LoadingState variant="inline" label="Cargando usuario..." className="w-full py-8" />;
	}

	if (userQuery.isError || !user) {
		return (
			<section>
				<Link to="/admin/usuarios" className="text-sm font-semibold text-[#385347] underline">
					Volver a usuarios
				</Link>
				<p role="alert" className="mt-4 text-red-700">
					No se pudo cargar el usuario:{" "}
					{userQuery.error instanceof Error ? userQuery.error.message : "Usuario no encontrado"}
				</p>
			</section>
		);
	}

	return (
		<section>
			<div className="mb-6 flex flex-wrap items-end justify-between gap-4">
				<div>
					<Link to="/admin/usuarios" className="text-sm font-semibold text-[#385347] underline">
						Volver a usuarios
					</Link>
					<h2 className="mt-3 font-serif text-4xl tracking-[-0.04em] text-[#385347]">
						Detalles de {(user.firstName != "" && user.lastName != "") ? `${user.firstName} ${user.lastName}` : <em>{user.email}</em>}
					</h2>
					{user.email != "" && user.telefono != "" && <p className="mt-2 text-sm text-[#68716a]">{user.email} &nbsp;•&nbsp; {user.telefono}</p>}
					<button
						type="button"
						onClick={() => setIsEditUserModalOpen(true)}
						className="mt-3 rounded-md bg-[#385347] px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-[#2c4238]"
					>
						Editar usuario
					</button>
					<button
						type="button"
						onClick={() => setIsChangePasswordModalOpen(true)}
						className="ml-2 mt-3 rounded-md border border-[#d8d5ca] px-3 py-1.5 text-sm font-semibold text-[#385347] transition hover:bg-[#edf2e8]"
					>
						Cambiar contraseña
					</button>
				</div>
				<label className="flex items-center gap-2 text-sm text-[#68716a]">
					Filas por página
					<select
						value={pageSize}
						onChange={(event) => {
							updateSearchParameters({
								page: 1,
								pageSize: event.target.value,
							});
						}}
						className="rounded-md border border-[#d8d5ca] bg-[#fffdf9] px-3 py-2 text-[#202722]"
					>
						{RESERVATION_PAGE_SIZE_OPTIONS.map((size) => (
							<option key={size} value={size}>{size}</option>
						))}
					</select>
				</label>
			</div>

			<div className="mb-4 flex flex-wrap items-center gap-3">
				<span className="text-sm font-semibold text-[#385347]">Filtrar reservas por departamento:</span>
				<button
					type="button"
					onClick={() => setIsApartmentPickerOpen(true)}
					className="rounded-md border border-[#d8d5ca] px-3 py-2 text-sm font-semibold text-[#385347] transition hover:bg-[#edf2e8]"
				>
					{apartmentFilter ? apartmentFilter.label : "Elegir departamento"}
				</button>
				{apartmentFilter && (
					<button
						type="button"
						onClick={() => {
							updateSearchParameters({
								page: 1,
								apartmentId: null,
								apartmentLabel: null,
							});
						}}
						className="rounded-md border border-[#d8d5ca] px-3 py-2 text-sm font-semibold text-[#385347] transition hover:bg-[#edf2e8]"
					>
						Quitar filtro
					</button>
				)}
			</div>

			<fieldset className="mb-5">
				<legend className="mb-2 text-sm font-semibold text-[#385347]">Filtrar por fecha</legend>
				<div className="flex flex-wrap gap-x-5 gap-y-2">
					{([
						["all", "Todas"],
						["past", "Pasadas"],
						["future", "Próximas"],
					] as const).map(([value, label]) => (
						<label key={value} className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#424a44]">
							<input
								type="radio"
								name="user-reservation-date-filter"
								value={value}
								checked={dateFilter === value}
								onChange={() => {
									updateSearchParameters({
										page: 1,
										dateFilter: value === "all" ? null : value,
									});
								}}
								className="accent-[#385347]"
							/>
							{label}
						</label>
					))}
				</div>
			</fieldset>

			<fieldset className="mb-5">
				<legend className="mb-2 text-sm font-semibold text-[#385347]">Filtrar por estado</legend>
				<div className="flex flex-wrap gap-x-5 gap-y-2">
					<label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#424a44]">
						<input
							type="radio"
							name="user-reservation-state-filter"
							value="all"
							checked={stateFilter === "all"}
							onChange={() => {
								updateSearchParameters({
									page: 1,
									state: null,
								});
							}}
							className="accent-[#385347]"
						/>
						Todas
					</label>
					{RESERVATION_STATE_FILTERS.map((state) => (
						<label key={state} className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#424a44]">
							<input
								type="radio"
								name="user-reservation-state-filter"
								value={state}
								checked={stateFilter === state}
								onChange={() => {
									updateSearchParameters({
										page: 1,
										state,
									});
								}}
								className="accent-[#385347]"
							/>
							{getReservationStateLabel(state)}
						</label>
					))}
				</div>
			</fieldset>

			<label className="mb-3 inline-flex cursor-pointer items-center gap-2 text-sm text-[#424a44]">
				<input
					type="checkbox"
					checked={includeDeleted}
					onChange={(event) => {
						updateSearchParameters({
							page: 1,
							includeDeleted: event.target.checked ? "true" : null,
						});
					}}
					className="accent-[#385347]"
				/>
				Mostrar reservas con elementos eliminados
			</label>

			{/* <em className="mb-3 inline-block text-sm text-muted-foreground">
				Desplazese hacia la derecha en la tabla para ver acciones y más resultados
			</em> */}
			<div className="overflow-x-auto rounded-md border border-[#e0ded5] bg-[#fffdf9]">
				<table className="w-full min-w-[1000px] border-collapse text-left text-sm">
					<thead className="bg-[#edf2e8] text-[#385347]">
						<tr>
							<th scope="col" className="px-5 py-4 font-semibold">Estadía</th>
							<th scope="col" className="px-5 py-4 font-semibold">Departamento</th>
							<th scope="col" className="px-5 py-4 font-semibold">Pagos</th>
							<th scope="col" className="px-5 py-4 font-semibold">Estado</th>
							<th scope="col" className="px-5 py-4 font-semibold">Acciones</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-[#ece7df] text-[#202722]">
						{reservationsQuery.isPending ? (
							<tr>
								<td colSpan={5} className="px-5 py-8 text-center">
									<LoadingState variant="inline" label="Cargando reservas..." className="w-full" />
								</td>
							</tr>
						) : reservationsQuery.isError ? (
							<tr>
								<td colSpan={5} className="px-5 py-8 text-center text-red-700">
									No se pudieron cargar las reservas:{" "}
									{reservationsQuery.error instanceof Error
										? reservationsQuery.error.message
										: "Error desconocido"}
								</td>
							</tr>
						) : !reservationsPage || reservationsPage.totalRecords === 0 ? (
							<tr>
								<td colSpan={5} className="px-5 py-8 text-center text-[#68716a]">
									No hay reservas para los filtros seleccionados.
								</td>
							</tr>
						) : (
							reservationsPage.data.map((reservation) => (
								<tr key={reservation.reservationId}>
									<td className="whitespace-nowrap px-5 py-4">
										<p className="font-medium">{formatDate(reservation.checkInDate)}</p>
										<p className="mt-1 text-xs text-[#68716a]">hasta {formatDate(reservation.checkOutDate)}</p>
										<p className="mt-3 text-xs italic text-[#68716a]">Creada el {formatDate(reservation.createdAt)}</p>
									</td>
									<td className="px-5 py-4">
										{reservation.apartment && !reservation.apartment.isDeleted ? (
											<div className="flex min-w-52 items-center gap-3">
												{reservation.apartment.coverImgUrl ? (
													<img
														src={resolveImageUrl(reservation.apartment.coverImgUrl)}
														alt=""
														className="h-14 w-16 shrink-0 rounded object-cover"
													/>
												) : (
													<div aria-hidden="true" className="flex h-14 w-16 shrink-0 items-center justify-center rounded bg-[#edf2e8] text-xs text-[#68716a]">
														Sin foto
													</div>
												)}
												<div>
													<p className="font-semibold text-[#385347]">{reservation.apartment.name}</p>
													<p className="mt-1 text-xs text-[#68716a]">{reservation.apartment.location}</p>
													<p className="mt-1 text-xs text-[#68716a]">{formatCurrency(reservation.apartment.price)} / noche</p>
												</div>
											</div>
										) : (
											<div className="min-w-52">
												<p className="font-medium text-[#68716a]">Departamento no disponible</p>
												<p className="mt-1 break-all font-mono text-xs text-[#68716a]">{reservation.apartmentId}</p>
												<p className="mt-1 text-xs text-[#68716a]">Este departamento probablemente fue eliminado</p>
											</div>
										)}
									</td>
									<td className="px-5 py-4">
										<div className="min-w-48">
											<p className="font-semibold text-[#385347]">
												{formatCurrency(getPaymentsTotal(reservation.payments))}
												<span className="ml-1 font-normal text-[#68716a]">pagado de {formatCurrency(getReservationFullPrice(reservation))}</span>
											</p>
											{reservation.payments.length > 0 ? (
												<details className="mt-2">
													<summary className="cursor-pointer text-xs font-medium text-[#385347] underline decoration-[#d3d0c6] underline-offset-2">
														Ver {reservation.payments.length} {reservation.payments.length === 1 ? "pago" : "pagos"}
													</summary>
													<ul className="mt-2 space-y-2">
														{reservation.payments.map((payment) => (
															<li key={payment.id} className="rounded border border-[#ece7df] bg-white px-2.5 py-2 text-xs">
																<div className="flex items-center justify-between gap-3">
																	<span className="font-semibold">{formatCurrency(payment.amount)}</span>
																	<span className="text-[#68716a]">Estado {getPaymentStatusLabel(payment.paymentStatus)}</span>
																</div>
																<p className="mt-1 text-[#68716a]">
																	{formatPaymentDate(payment.paymentDate)} · {payment.isManual ? "Manual" : "En línea"}
																	{payment.isSign ? " · Seña" : ""}{payment.isRefund ? " · Reembolso" : ""}
																</p>
															</li>
														))}
													</ul>
												</details>
											) : <p className="mt-1 text-xs text-[#68716a]">Sin pagos registrados</p>}
										</div>
									</td>
									<td className="px-5 py-4">
										<div className="flex flex-col items-start gap-2">
											<span className={`${statusColors(reservation.state)} inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold`}>
												{getReservationStateLabel(reservation.state)}
											</span>
											{reservation.hasConflict && (
												<span className={"bg-red-700 text-white inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold"}>
													Reserva no valida por conflictos
												</span>
											)}
										</div>
									</td>
									<td className="px-5 py-4">
										<div className="flex min-w-40 flex-wrap gap-2">
											{reservation.apartment?.isDeleted || reservation.appUser?.isDeleted ? (
												<em className="text-xs text-muted-foreground">El departamento o el usuario asociado fue eliminado. No puede modificar esta reserva.</em>
											) : reservation.state === ReservationState.Cancelled ? (
												reservation.hasConflict ? (
													<em className="text-xs text-muted-foreground" role="status">
														No se puede descancelar: las fechas se superponen con una reserva confirmada
														{reservation.conflictId ? ` (${reservation.conflictId})` : ""}.
													</em>
												) : isFutureDateOnly(reservation.checkInDate) ? (
													<button
														type="button"
														disabled={uncancelingReservationIds.has(reservation.reservationId)}
														onClick={() => {
															if (window.confirm("¿Descancelar esta reserva?")) {
																uncancelMutation.mutate(reservation.reservationId);
															}
														}}
														className="rounded-lg bg-[#385347] px-4 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#2c4238] disabled:cursor-not-allowed disabled:opacity-60"
													>
														{uncancelingReservationIds.has(reservation.reservationId)
															? "Descancelando..."
															: "Descancelar"}
													</button>
												) : (
													<em className="text-xs text-muted-foreground">
														No se puede descancelar una reserva cuya fecha de ingreso ya comenzó.
													</em>
												)
											) : isPastDateOnly(reservation.checkOutDate) ? (
												<em className="text-xs text-muted-foreground">Esta reserva ya terminó. No puede modificarla.</em>
											) : (
												<>
													{
														reservation.hasConflict ? (
															<em className="text-xs text-muted-foreground">No se pueden agregar pagos a reservas con conflictos de fecha.</em>
														) : reservation.state === ReservationState.ConfirmedPaymentComplete ||
															reservation.state === ReservationState.PaymentPending ? (
															<em className="text-xs text-muted-foreground">
																{reservation.state === ReservationState.PaymentPending
																	? "Esta reserva tiene un pago pendiente. No puede agregar pagos."
																	: "Esta reserva tiene sus pagos completos. No puede agregar pagos."}
															</em>
														) : (
															<button
																type="button"
																onClick={() => setSelectedReservation(reservation)}
																className="rounded-lg bg-[#385347] px-4 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#2c4238]"
															>
																Registrar Pago
															</button>
														)}
													{isReservationStartInFuture(reservation.checkInDate) ? (
															<button
																type="button"
																onClick={() => setReservationToCancel(reservation)}
																className="rounded-lg bg-red-700 px-4 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-800"
															>
																Cancelar
															</button>
													) : (
														<em className="text-xs text-muted-foreground">No se pueden cancelar reservas pasadas o que ya estan comenzando.</em>
													)}
												</>
											)}
										</div>
									</td>
								</tr>
							))
						)}
					</tbody>
				</table>
			</div>

			{reservationsPage && reservationsPage.totalRecords > 0 && (
				<PaginationControls
					currentPage={pageNumber}
					totalPages={reservationsPage.totalPages}
					summary={`Página ${reservationsPage.pageNumber} de ${reservationsPage.totalPages} · ${reservationsPage.totalRecords} reservas`}
					onPageChange={(page) => updateSearchParameters({ page })}
					isDisabled={reservationsQuery.isFetching}
					ariaLabel={`Paginación de reservas de ${user.name ?? user.firstName}`}
				/>
			)}
			<AddPaymentModal
				reservation={selectedReservation}
				onClose={() => setSelectedReservation(null)}
			/>
			<EditUserModal
				user={isEditUserModalOpen ? user : null}
				onClose={() => setIsEditUserModalOpen(false)}
			/>
			<ChangeAdminUserPasswordModal
				user={isChangePasswordModalOpen ? user : null}
				onClose={() => setIsChangePasswordModalOpen(false)}
			/>
			<CancelReservationModal
				isOpen={reservationToCancel !== null}
				onClose={() => setReservationToCancel(null)}
				onConfirm={() => {
					if (window.confirm("¿Cancelar reserva?") && reservationToCancel) {
						cancelMutation.mutate(reservationToCancel.reservationId);
					}
				}}
				reservation={reservationToCancel}
				isPending={cancelMutation.isPending}
			/>
			<ReservationSearchSelectionModal
				isOpen={isApartmentPickerOpen}
				type="apartment"
				onClose={() => setIsApartmentPickerOpen(false)}
				onSelect={(id, label) => {
					updateSearchParameters({
						page: 1,
						apartmentId: id,
						apartmentLabel: label,
					});
					setIsApartmentPickerOpen(false);
				}}
			/>
		</section>
	);
}
