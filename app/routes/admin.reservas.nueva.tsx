import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import type { DepartamentoData } from "~/models/Departamento";
import {
	AdminReservationDateFilter,
	createAdminReservation,
	getAdminUsers,
	getAdminReservationsByApartment,
	getApartments,
	searchAdminUsers,
} from "~/utils/api";
import ReservationCalendar, {
	hasReservedDateInRange,
} from "~/components/ReservationCalendar";
import LoadingState from "~/components/LoadingState";
import PaginationControls from "~/components/PaginationControls";
import { ReservationState, type Reserva } from "~/types/Reserva";
import type { UserSearchDto } from "~/types/User";
import {
	parseDateOnly,
	serializeDateOnly,
	serializeDateOnlyInput,
} from "~/utils/dateOnly";

const RESERVATIONS_PAGE_SIZE = 100;
const USER_PAGE_SIZE_OPTIONS = [5, 10, 15];

type ReservationFormValues = {
	apartmentId: string;
	startDate: string;
	endDate: string;
	firstName: string;
	lastName: string;
	telefono: string;
	email: string;
};

const initialValues: ReservationFormValues = {
	apartmentId: "",
	startDate: "",
	endDate: "",
	firstName: "",
	lastName: "",
	telefono: "",
	email: "",
};

function dateKey(date: Date): string {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function isReservationDateReserved(date: Date, reservations: Reserva[]): boolean {
	const currentDate = dateKey(date);
	return reservations.some((reservation) => {
		const checkInDate = dateKey(parseDateOnly(reservation.checkInDate));
		const checkOutDate = dateKey(parseDateOnly(reservation.checkOutDate));
		return (
			currentDate >= checkInDate &&
			currentDate < checkOutDate &&
			(reservation.reservationState === ReservationState.ConfirmedPaymentIncomplete ||
				reservation.reservationState === ReservationState.ConfirmedPaymentComplete ||
				reservation.reservationState === ReservationState.PaymentPending)
		);
	});
}

export function meta() {
	return [{ title: "Crear reserva | Administración | Reservas Moreno" }];
}

export default function AdminCrearReservaPage() {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const [values, setValues] = useState(initialValues);
	const [isRegisteredUser, setIsRegisteredUser] = useState(true);
	const [selectedUser, setSelectedUser] = useState<UserSearchDto | null>(null);
	const [userSearchInput, setUserSearchInput] = useState("");
	const [userSearchQuery, setUserSearchQuery] = useState("");
	const [userPageNumber, setUserPageNumber] = useState(1);
	const [userPageSize, setUserPageSize] = useState(10);
	const [month, setMonth] = useState(
		() => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
	);
	const apartmentsQuery = useQuery<DepartamentoData[]>({
		queryKey: ["apartments"],
		queryFn: getApartments,
	});
	const usersQuery = useQuery({
		queryKey: ["admin-users", "reservation-create", userPageNumber, userPageSize, userSearchQuery],
		queryFn: () =>
			userSearchQuery
				? searchAdminUsers(userPageNumber, userPageSize, userSearchQuery, true)
				: getAdminUsers(userPageNumber, userPageSize, true),
		enabled: isRegisteredUser,
		meta: { errorMessage: "No pudimos cargar los usuarios." },
	});
	const reservationsQuery = useQuery<Reserva[]>({
		queryKey: ["reservations", values.apartmentId],
		queryFn: async () => {
			if (!values.apartmentId) {
				throw new Error("Seleccioná un departamento para consultar la disponibilidad.");
			}

			const reservations: Reserva[] = [];
			for (let pageNumber = 1; ; pageNumber += 1) {
				const page = await getAdminReservationsByApartment(
					values.apartmentId,
					pageNumber,
					RESERVATIONS_PAGE_SIZE,
					AdminReservationDateFilter.Future,
				);
				reservations.push(
					...page.data.map((reservation) => ({
						id: reservation.reservationId,
						apartmentId: reservation.apartmentId,
						checkInDate: reservation.checkInDate,
						checkOutDate: reservation.checkOutDate,
						reservationState: reservation.state,
					})),
				);

				if (pageNumber >= page.totalPages) return reservations;
			}
		},
		enabled: Boolean(values.apartmentId),
		meta: { errorMessage: "No pudimos cargar las reservas futuras de este departamento." },
	});
	const selectedRangeUnavailable =
		values.startDate && values.endDate && reservationsQuery.data
			? hasReservedDateInRange(
				parseDateOnly(values.startDate),
				parseDateOnly(values.endDate),
				(date) => isReservationDateReserved(date, reservationsQuery.data),
			)
			: false;

	const mutation = useMutation({
		mutationFn: createAdminReservation,
		meta: { silent: true },
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["admin-reservations"] });
			await queryClient.invalidateQueries({
				queryKey: ["reservations", values.apartmentId],
			});
			toast.success("Reserva creada correctamente");
			setValues(initialValues);
			setIsRegisteredUser(true);
			setSelectedUser(null);
			navigate("/admin/reservas", { replace: true });
		},
		onError: (error) => {
			toast.error(error instanceof Error ? error.message : "No se pudo crear la reserva");
		},
	});

	function updateField(field: keyof ReservationFormValues, value: string) {
		setValues((current) => ({ ...current, [field]: value }));
	}

	function selectApartment(apartmentId: string) {
		setValues((current) => ({
			...current,
			apartmentId,
			startDate: "",
			endDate: "",
		}));
	}

	function handleCalendarRangeChange(startDate?: Date, endDate?: Date) {
		setValues((current) => ({
			...current,
			startDate: startDate ? serializeDateOnly(startDate).slice(0, 10) : "",
			endDate: endDate ? serializeDateOnly(endDate).slice(0, 10) : "",
		}));
	}

	function applyUserSearch() {
		setUserPageNumber(1);
		setUserSearchQuery(userSearchInput.trim());
	}

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();

		if (reservationsQuery.isFetching) {
			toast.error("Esperá a que se verifique la disponibilidad.");
			return;
		}

		if (reservationsQuery.isError || !reservationsQuery.data) {
			toast.error("No se pudo verificar la disponibilidad. Intentá nuevamente.");
			return;
		}

		if (!values.startDate || !values.endDate) {
			toast.error("Seleccioná las fechas de ingreso y salida.");
			return;
		}

		if (values.endDate <= values.startDate) {
			toast.error("La fecha de salida debe ser posterior a la fecha de ingreso.");
			return;
		}

		if (selectedRangeUnavailable) {
			toast.error("El rango seleccionado incluye fechas que no están disponibles.");
			return;
		}

		if (isRegisteredUser && !selectedUser) {
			toast.error("Seleccioná un usuario registrado.");
			return;
		}

		if (
			!isRegisteredUser &&
			(!values.firstName.trim() ||
				!values.lastName.trim() ||
				!values.telefono.trim() ||
				!values.email.trim())
		) {
			toast.error("Completá todos los datos del usuario invitado.");
			return;
		}

		mutation.mutate({
			apartmentId: values.apartmentId,
			startDate: serializeDateOnlyInput(values.startDate),
			endDate: serializeDateOnlyInput(values.endDate),
			isRegisteredUser,
			userId: isRegisteredUser ? selectedUser?.id ?? null : null,
			guestUserInfo: isRegisteredUser
				? null
				: {
					firstName: values.firstName.trim(),
					lastName: values.lastName.trim(),
					telefono: values.telefono.trim(),
					email: values.email.trim(),
				},
		});
	}

	const usersPage = usersQuery.data;
	const users = usersPage?.data ?? [];

	return (
		<div className="min-w-0 space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-4 sm:items-end">
				<div>
					<h2 className="font-serif text-3xl tracking-[-0.04em] text-[#385347] sm:text-4xl">
						Crear reserva manual
					</h2>
					<p className="mt-2 text-sm text-[#68716a]">
						Elegí el departamento, las fechas y el usuario de la reserva.
					</p>
				</div>
				<Link
					to="/admin/reservas"
					className="w-full rounded-md border border-[#d8d5ca] px-4 py-2.5 text-center text-sm font-semibold text-[#385347] transition hover:bg-[#edf2e8] sm:w-auto"
				>
					Volver a reservas
				</Link>
			</div>

			<form onSubmit={submit} className="space-y-6">
				<div className="grid min-w-0 items-start gap-4 sm:gap-6 xl:grid-cols-2">
					<section className="min-w-0 rounded-md border border-[#e0ded5] bg-[#fffdf9] p-3 sm:p-5">
						<h3 className="text-lg font-semibold text-[#385347]">Departamento y fechas</h3>
						<label className="mt-4 block text-sm font-medium text-[#424a44]">
							Departamento
							<select
								required
								value={values.apartmentId}
								onChange={(event) => selectApartment(event.target.value)}
								disabled={apartmentsQuery.isLoading || apartmentsQuery.isError}
								className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
							>
								<option value="">
									{apartmentsQuery.isLoading ? "Cargando departamentos..." : "Seleccioná un departamento"}
								</option>
								{apartmentsQuery.data?.map((apartment) => (
									<option key={apartment.id} value={apartment.id}>
										{apartment.name}
									</option>
								))}
							</select>
							{apartmentsQuery.isError && (
								<span className="mt-1 block font-normal text-red-700">
									No se pudieron cargar los departamentos.
								</span>
							)}
							{apartmentsQuery.data?.length === 0 && (
								<span className="mt-1 block font-normal text-[#68716a]">
									No hay departamentos disponibles para reservar.
								</span>
							)}
						</label>

						<div className="mt-5">
							<p className="text-sm font-medium text-[#424a44]">Fechas de reserva</p>
							{!values.apartmentId ? (
								<p className="mt-2 text-sm text-[#68716a]">
									Seleccioná un departamento para consultar su disponibilidad.
								</p>
							) : reservationsQuery.isFetching ? (
								<LoadingState
									variant="inline"
									label="Cargando reservas futuras..."
									className="mt-2"
								/>
							) : null}
							{reservationsQuery.isError && !reservationsQuery.isFetching && (
								<p className="mt-2 text-sm text-red-700" role="alert">
									No se pudo cargar la disponibilidad.{" "}
									<button
										type="button"
										onClick={() => void reservationsQuery.refetch()}
										className="font-semibold underline"
									>
										Reintentar
									</button>
								</p>
							)}
							<div className=" block m-auto max-w-2xl ">
								<ReservationCalendar
									month={month}
									onMonthChange={setMonth}
									startDate={values.startDate ? parseDateOnly(values.startDate) : undefined}
									endDate={values.endDate ? parseDateOnly(values.endDate) : undefined}
									onRangeChange={handleCalendarRangeChange}
									isDateReserved={(date) =>
										isReservationDateReserved(date, reservationsQuery.data ?? [])
									}
									disabled={
										!values.apartmentId ||
										reservationsQuery.isFetching ||
										reservationsQuery.isError
									}
								/>
							</div>
							{selectedRangeUnavailable && (
								<p className="mt-2 text-sm text-red-700" role="alert">
									El rango seleccionado incluye fechas que no están disponibles.
								</p>
							)}
						</div>
					</section>

					<div className="min-w-0 space-y-4 sm:space-y-6">
						<fieldset className="min-w-0 rounded-md border border-[#e0ded5] bg-[#fffdf9] p-3 sm:p-5">
							<legend className="px-1 text-sm font-medium text-[#424a44]">Tipo de usuario</legend>
							<div className="flex flex-wrap gap-5">
								<label className="flex items-center gap-2 text-sm text-[#424a44]">
									<input
										type="radio"
										name="reservation-user-type"
										checked={isRegisteredUser}
										onChange={() => setIsRegisteredUser(true)}
									/>
									Usuario registrado
								</label>
								<label className="flex items-center gap-2 text-sm text-[#424a44]">
									<input
										type="radio"
										name="reservation-user-type"
										checked={!isRegisteredUser}
										onChange={() => setIsRegisteredUser(false)}
									/>
									Usuario invitado (Guest)
								</label>
							</div>
						</fieldset>

						{isRegisteredUser ? (
							<section className="min-w-0 rounded-md border border-[#e0ded5] bg-[#fffdf9] p-3 sm:p-5">
								<div>
									<h3 className="text-lg font-semibold text-[#385347]">Seleccionar usuario</h3>
									<p className="mt-1 text-sm text-[#68716a]">
										Buscá por nombre, apellido o email y elegí un usuario de la lista.
									</p>
								</div>

								{selectedUser && (
									<div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-[#edf2e8] p-3 text-sm text-[#385347]">
										<p className="min-w-0 break-words">
											Seleccionado: <strong>{selectedUser.name} {selectedUser.lastName}</strong>
											{" · "}{selectedUser.email}
										</p>
										<button
											type="button"
											onClick={() => setSelectedUser(null)}
											className="font-semibold underline"
										>
											Quitar selección
										</button>
									</div>
								)}

								<div role="search" className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
									<label className="flex w-full min-w-0 flex-col gap-1.5 text-sm font-medium text-[#385347] sm:min-w-56 sm:flex-1">
										Nombre, apellido o email
										<input
											type="search"
											value={userSearchInput}
											onChange={(event) => setUserSearchInput(event.target.value)}
											onKeyDown={(event) => {
												if (event.key === "Enter") {
													event.preventDefault();
													applyUserSearch();
												}
											}}
											placeholder="Ingresá nombre, apellido o email"
											className="w-full rounded-md border border-[#d8d5ca] bg-white px-3 py-2 text-[#202722] placeholder:text-[#92978f]"
										/>
									</label>
									<label className="flex items-center gap-2 text-sm text-[#68716a]">
										Filas por página
										<select
											value={userPageSize}
											onChange={(event) => {
												setUserPageSize(Number(event.target.value));
												setUserPageNumber(1);
											}}
											className="rounded-md border border-[#d8d5ca] bg-white px-3 py-2 text-[#202722]"
										>
											{USER_PAGE_SIZE_OPTIONS.map((size) => (
												<option key={size} value={size}>{size}</option>
											))}
										</select>
									</label>
									<button
										type="button"
										onClick={applyUserSearch}
										disabled={usersQuery.isFetching}
										className="w-full rounded-md bg-[#385347] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2c4238] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
									>
										Buscar
									</button>
									{(userSearchQuery || userSearchInput) && (
										<button
											type="button"
											onClick={() => {
												setUserSearchInput("");
												setUserSearchQuery("");
												setUserPageNumber(1);
											}}
											className="w-full rounded-md border border-[#d8d5ca] px-4 py-2 text-sm font-semibold text-[#385347] hover:bg-[#edf2e8] sm:w-auto"
										>
											Limpiar búsqueda
										</button>
									)}
								</div>

								<div
									role="region"
									aria-label="Resultados de búsqueda de usuarios"
									tabIndex={0}
									className="mt-4 min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-md border border-[#e0ded5]"
								>
									<table className="w-full min-w-[560px] border-collapse text-left text-sm">
										<thead className="bg-[#edf2e8] text-[#385347]">
											<tr>
												<th scope="col" className="px-4 py-3 font-semibold">Seleccionar</th>
												<th scope="col" className="px-4 py-3 font-semibold">Nombre</th>
												<th scope="col" className="px-4 py-3 font-semibold">Apellido</th>
												<th scope="col" className="px-4 py-3 font-semibold">Email</th>
											</tr>
										</thead>
										<tbody className="divide-y divide-[#ece7df] text-[#202722]">
											{usersQuery.isLoading ? (
												<tr>
													<td colSpan={4} className="px-4 py-8 text-center">
														<LoadingState variant="inline" label="Cargando usuarios..." className="w-full" />
													</td>
												</tr>
											) : usersQuery.isError ? (
												<tr>
													<td colSpan={4} className="px-4 py-8 text-center text-red-700">
														No se pudieron cargar los usuarios.{" "}
														<button
															type="button"
															onClick={() => void usersQuery.refetch()}
															className="font-semibold underline"
														>
															Reintentar
														</button>
													</td>
												</tr>
											) : users.length === 0 ? (
												<tr>
													<td colSpan={4} className="px-4 py-8 text-center text-[#68716a]">
														{userSearchQuery
															? "No se encontraron usuarios para esa búsqueda."
															: "No hay usuarios registrados."}
													</td>
												</tr>
											) : (
												users.map((user) => {
													const isSelected = selectedUser?.id === user.id;
													return (
														<tr key={user.id} className={isSelected ? "bg-[#f3f6ef]" : undefined}>
															<td className="px-4 py-3">
																<button
																	type="button"
																	onClick={() => setSelectedUser(user)}
																	aria-pressed={isSelected}
																	className={`rounded-md px-3 py-1.5 text-sm font-semibold ${isSelected
																		? "bg-[#dce8d8] text-[#385347]"
																		: "bg-[#385347] text-white hover:bg-[#2c4238]"
																		}`}
																>
																	{isSelected ? "Seleccionado" : "Elegir"}
																</button>
															</td>
															<td className="px-4 py-3">{user.name}</td>
															<td className="px-4 py-3">{user.lastName}</td>
															<td className="break-all px-4 py-3">{user.email}</td>
														</tr>
													);
												})
											)}
										</tbody>
									</table>
								</div>

								{usersPage && usersPage.totalRecords > 0 && (
									<PaginationControls
										currentPage={userPageNumber}
										totalPages={usersPage.totalPages}
										summary={`Página ${usersPage.pageNumber} de ${usersPage.totalPages} · ${usersPage.totalRecords} usuarios`}
										onPageChange={setUserPageNumber}
										isDisabled={usersQuery.isFetching}
										ariaLabel="Paginación del selector de usuarios"
									/>
								)}
							</section>
						) : (
							<section className="grid min-w-0 gap-4 rounded-md border border-[#e0ded5] bg-[#fffdf9] p-3 sm:grid-cols-2 sm:p-5">
								<label className="block text-sm font-medium text-[#424a44]">
									Nombre
									<input
										type="text"
										required
										value={values.firstName}
										onChange={(event) => updateField("firstName", event.target.value)}
										className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
									/>
								</label>
								<label className="block text-sm font-medium text-[#424a44]">
									Apellido
									<input
										type="text"
										required
										value={values.lastName}
										onChange={(event) => updateField("lastName", event.target.value)}
										className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
									/>
								</label>
								<label className="block text-sm font-medium text-[#424a44]">
									Teléfono
									<input
										type="tel"
										required
										value={values.telefono}
										onChange={(event) => updateField("telefono", event.target.value)}
										className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
									/>
								</label>
								<label className="block text-sm font-medium text-[#424a44]">
									Email
									<input
										type="email"
										required
										value={values.email}
										onChange={(event) => updateField("email", event.target.value)}
										className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
									/>
								</label>
							</section>
						)}
					</div>
				</div>

				<div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
					<Link
						to="/admin/reservas"
						className="w-full rounded-lg border border-[#d8d5cd] px-4 py-2 text-center text-sm font-medium text-[#424a44] transition hover:bg-[#f1efe9] sm:w-auto"
					>
						Cancelar
					</Link>
					<button
						type="submit"
						disabled={
							mutation.isPending ||
							!values.apartmentId ||
							apartmentsQuery.isLoading ||
							apartmentsQuery.isError ||
							reservationsQuery.isFetching ||
							reservationsQuery.isError ||
							selectedRangeUnavailable ||
							(isRegisteredUser && (!selectedUser || usersQuery.isFetching || usersQuery.isError)) ||
							apartmentsQuery.data?.length === 0
						}
						className="w-full rounded-lg bg-[#385347] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#2c4238] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#385347]/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
					>
						{mutation.isPending ? "Guardando..." : "Crear reserva"}
					</button>
				</div>
			</form>
		</div>
	);
}
