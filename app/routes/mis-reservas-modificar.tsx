import { Link, useNavigate, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CardPayment, initMercadoPago } from "@mercadopago/sdk-react";
import { CheckCircle2, ChevronLeft, CreditCard, X } from "lucide-react";
import api from "~/utils/api";
import LoadingState from "~/components/LoadingState";
import ReservationCalendar, {
	hasReservedDateInRange,
	normalizeDateRange,
} from "~/components/ReservationCalendar";
import { useAuthentication } from "~/components/NavegacionUsuario";
import { ReservationState } from "~/types/Reserva";
import type { ReservationDetail } from "~/types/ReservationDetail";
import { RESERVATION_STATE_LABEL } from "~/types/reservationState";
import {
	differenceInCalendarDays,
	isWithin24HoursOfCheckIn,
	parseDateOnly,
	serializeDateOnly,
} from "~/utils/dateOnly";
import { trackedFetch } from "~/utils/requestProgress";
import { statusColors } from "~/types/pills";

const apiBaseUrl = import.meta.env.VITE_API_URL;

type ReservationReservation = {
	id: string;
	checkInDate: string;
	checkOutDate: string;
	reservationState: ReservationState;
};

function formatDate(value: string | Date) {
	return new Intl.DateTimeFormat("es-AR", {
		day: "numeric",
		month: "long",
		year: "numeric",
	}).format(typeof value === "string" ? parseDateOnly(value) : value);
}

function dateKey(date: Date): string {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getReservationStateLabel(state: ReservationState) {
	return RESERVATION_STATE_LABEL[state] ?? "Desconocido";
}

export function meta() {
	return [{ title: "Reprogramar reserva | Reservas Moreno" }];
}

export default function MisReservasModificarPage() {
	const { id } = useParams();
	const navigate = useNavigate();
	const authQuery = useAuthentication();

	const reservaQuery = useQuery<ReservationDetail>({
		queryKey: ["my-reservation-detail", id],
		queryFn: async () => (await api.get(`/api/reservation/${id}`)).data,
		enabled: Boolean(authQuery.data) && Boolean(id),
		meta: { silent: true },
		refetchInterval: 30_000,
	});
	const reservationApartmentId = reservaQuery.data?.apartmentId;

	const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
	const [rangeStart, setRangeStart] = useState<Date | undefined>();
	const [rangeEnd, setRangeEnd] = useState<Date | undefined>();
	const [step, setStep] = useState<"dates" | "payment" | "success">("dates");
	const [showCardForm, setShowCardForm] = useState(false);
	const [isProcessingPayment, setIsProcessingPayment] = useState(false);
	const [paymentError, setPaymentError] = useState<string | null>(null);
	const [userEmail, setUserEmail] = useState("test@gmail.com");
	const [existingReservations, setExistingReservations] = useState<ReservationReservation[]>([]);
	const [isLoadingAvailability, setIsLoadingAvailability] = useState(true);
	const [availabilityError, setAvailabilityError] = useState<string | null>(null);
	const [dateSelectionError, setDateSelectionError] = useState<string | null>(null);

	useEffect(() => {
		initMercadoPago(import.meta.env.VITE_MP_PUBLIC_KEY);
	}, []);

	useEffect(() => {
		if (!reservaQuery.data) return;
		const res = reservaQuery.data;
		setRangeStart(parseDateOnly(res.checkInDate));
		setRangeEnd(parseDateOnly(res.checkOutDate));

		const now = new Date();
		const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
		const reservationDate = parseDateOnly(res.checkInDate);
		const reservationMonth = new Date(
			reservationDate.getFullYear(),
			reservationDate.getMonth(),
			1,
		);

		if (reservationMonth.getTime() === nextMonth.getTime()) {
			setMonth(nextMonth);
		}
	}, [
		reservaQuery.data?.reservationId,
		reservaQuery.data?.checkInDate,
		reservaQuery.data?.checkOutDate,
	]);

	useEffect(() => {
		if (!reservaQuery.data) return;
		if (reservaQuery.data.apartment?.isDisabled) {
			setIsLoadingAvailability(false);
			return;
		}
		if (!reservationApartmentId) {
			setIsLoadingAvailability(false);
			setAvailabilityError("No se pudo verificar la disponibilidad de la propiedad.");
			return;
		}

		let isCancelled = false;
		setIsLoadingAvailability(true);
		setAvailabilityError(null);

		api.get(`/api/reservation/apartment/${reservationApartmentId}`)
			.then((response) => {
				const list = Array.isArray(response.data) ? response.data : response.data?.reservations;
				if (!Array.isArray(list)) {
					throw new Error("La respuesta de disponibilidad no tiene un formato válido.");
				}
				if (!isCancelled) {
					setExistingReservations(list.filter((reservation: ReservationReservation) => reservation.id !== id));
				}
			})
			.catch(() => {
				if (!isCancelled) {
					setExistingReservations([]);
					setAvailabilityError("No se pudo verificar la disponibilidad. Intentá nuevamente más tarde.");
				}
			})
			.finally(() => {
				if (!isCancelled) setIsLoadingAvailability(false);
			});

		return () => {
			isCancelled = true;
		};
	}, [reservationApartmentId, id, reservaQuery.data?.apartment?.isDisabled]);

	const selectedDays = rangeStart && rangeEnd
		? Math.abs(differenceInCalendarDays(rangeStart, rangeEnd))
		: 0;

	const originalTotal = reservaQuery.data ?
		reservaQuery.data.fullCost : 0;

	const newTotal = selectedDays * (reservaQuery.data?.apartment?.price ?? 0);

	const delta = originalTotal == null ? 0 : Math.max(0, newTotal - originalTotal);
	const refund = originalTotal == null ? 0 : Math.max(0, originalTotal - newTotal);

	const formatPrice = (value: number) => `$${value.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;

	const selectedRange =
		rangeStart && rangeEnd ? normalizeDateRange(rangeStart, rangeEnd) : undefined;
	const isUnchangedDateRange = Boolean(
		reservaQuery.data &&
		selectedRange &&
		dateKey(selectedRange.startDate) ===
		dateKey(parseDateOnly(reservaQuery.data.checkInDate)) &&
		dateKey(selectedRange.endDate) ===
		dateKey(parseDateOnly(reservaQuery.data.checkOutDate)),
	);

	const isReservedDay = (day: Date) => {
		const current = dateKey(day);
		return existingReservations.some((reservation) => {
			const start = dateKey(parseDateOnly(reservation.checkInDate));
			const end = dateKey(parseDateOnly(reservation.checkOutDate));
			return current >= start && current < end && (
				reservation.reservationState === ReservationState.ConfirmedPaymentIncomplete ||
				reservation.reservationState === ReservationState.ConfirmedPaymentComplete ||
				reservation.reservationState === ReservationState.PaymentPending
			);
		});
	};

	const rangeHasReservedDay = (start: Date, end: Date) => {
		return hasReservedDateInRange(start, end, isReservedDay);
	};

	const restoreOriginalDateSelection = () => {
		if (!reservaQuery.data) return;

		const originalCheckIn = parseDateOnly(reservaQuery.data.checkInDate);
		setRangeStart(originalCheckIn);
		setRangeEnd(parseDateOnly(reservaQuery.data.checkOutDate));
		setMonth(
			new Date(originalCheckIn.getFullYear(), originalCheckIn.getMonth(), 1),
		);
	};

	const handleContinueToPayment = () => {
		if (reservaQuery.data?.apartment?.isDisabled) return;
		if (!rangeStart || !rangeEnd) return;
		if (isLoadingAvailability || availabilityError) {
			setDateSelectionError(
				availabilityError ?? "Esperá a que se verifique la disponibilidad.",
			);
			return;
		}
		if (rangeHasReservedDay(rangeStart, rangeEnd)) {
			restoreOriginalDateSelection();
			setDateSelectionError("El rango seleccionado incluye días que ya están reservados.");
			return;
		}
		setDateSelectionError(null);
		setStep("payment");
	};

	async function handlePaymentSubmit(formData: any): Promise<void> {
		if (reservaQuery.data?.apartment?.isDisabled) {
			throw new Error("Este departamento no está disponible para modificar la reserva.");
		}
		if (!rangeStart || !rangeEnd || !reservaQuery.data?.apartmentId) {
			throw new Error("Faltan datos de la reserva.");
		}
		if (isLoadingAvailability || availabilityError) {
			throw new Error(
				availabilityError ?? "Esperá a que se verifique la disponibilidad.",
			);
		}
		if (rangeHasReservedDay(rangeStart, rangeEnd)) {
			const message = "El rango seleccionado incluye días que ya están reservados.";
			restoreOriginalDateSelection();
			setStep("dates");
			setDateSelectionError(message);
			setPaymentError(null);
			throw new Error(message);
		}

		setIsProcessingPayment(true);
		setPaymentError(null);

		try {
			const { startDate, endDate } = normalizeDateRange(rangeStart, rangeEnd);
			const response = await trackedFetch(
				`${apiBaseUrl.replace(/\/$/, "")}/api/reservation/${reservaQuery.data.reservationId}/full`,
				{
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					credentials: "include",
					body: JSON.stringify({
						...formData,
						NewStartDate: serializeDateOnly(startDate),
						NewEndDate: serializeDateOnly(endDate),
						ReservationId: reservaQuery.data.reservationId,
					}),
				},
			);

			const rawText = await response.text();
			let data: any = null;
			if (rawText) {
				try { data = JSON.parse(rawText); } catch { data = { message: rawText }; }
			}

			if (!response.ok) {
				const message = data?.message ?? data?.error ?? data?.title ?? "No se pudo procesar el pago.";
				throw new Error(message);
			}

			const normalizedStatus = Number(data?.paymentStatus ?? data?.status ?? data?.payment_status ?? 0);
			setUserEmail(data.email ?? authQuery.data?.email ?? "tu correo");

			if (normalizedStatus === 2 || (response.ok && !normalizedStatus)) {
				setStep("success");
				return;
			}
			if (normalizedStatus === 1) {
				throw new Error("Pago pendiente. Mercado Pago continuará el proceso y te avisará cuando se confirme.");
			}
			if (normalizedStatus === 4) {
				throw new Error("El pago fue rechazado. Verificá los datos de tu tarjeta.");
			}
			if (normalizedStatus === 5) {
				throw new Error("El pago fue cancelado.");
			}

			throw new Error("El backend respondió un estado de pago no reconocido.");
		} catch (error) {
			setPaymentError(error instanceof Error ? error.message : "Error al procesar el pago.");
			throw error;
		} finally {
			setIsProcessingPayment(false);
		}
	}

	async function handleSaveDates(): Promise<void> {
		if (reservaQuery.data?.apartment?.isDisabled) {
			setPaymentError("Este departamento no está disponible para modificar la reserva.");
			return;
		}
		if (!rangeStart || !rangeEnd || !reservaQuery.data) {
			setPaymentError("Faltan datos de la reserva.");
			return;
		}
		if (isLoadingAvailability || availabilityError) {
			setPaymentError(
				availabilityError ?? "Esperá a que se verifique la disponibilidad.",
			);
			return;
		}
		if (rangeHasReservedDay(rangeStart, rangeEnd)) {
			restoreOriginalDateSelection();
			setStep("dates");
			setDateSelectionError("El rango seleccionado incluye días que ya están reservados.");
			setPaymentError(null);
			return;
		}

		const { startDate, endDate } = normalizeDateRange(rangeStart, rangeEnd);
		setIsProcessingPayment(true);
		setPaymentError(null);

		try {
			const response = await trackedFetch(
				`${apiBaseUrl.replace(/\/$/, "")}/api/reservation/${reservaQuery.data.reservationId}`,
				{
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					credentials: "include",
					body: JSON.stringify({
						NewStartDate: serializeDateOnly(startDate),
						NewEndDate: serializeDateOnly(endDate),
					}),
				},
			);

			const rawText = await response.text();
			let data: any = null;
			if (rawText) {
				try {
					data = JSON.parse(rawText);
				} catch {
					data = { message: rawText };
				}
			}

			if (!response.ok) {
				throw new Error(data?.message ?? data?.error ?? data?.title ?? "No se pudo modificar la reserva.");
			}

			setStep("success");
			await reservaQuery.refetch();
		} catch (error) {
			setPaymentError(error instanceof Error ? error.message : "No se pudo modificar la reserva.");
		} finally {
			setIsProcessingPayment(false);
		}
	}

	const paymentAmount = Math.max(0, delta);
	const oldReservationDays = reservaQuery.data
		? Math.max(
			1,
			Math.abs(
				differenceInCalendarDays(
					parseDateOnly(reservaQuery.data.checkInDate),
					parseDateOnly(reservaQuery.data.checkOutDate),
				),
			),
		)
		: 0;
	const requiresPaidModification = Boolean(
		reservaQuery.data &&
		selectedDays > oldReservationDays &&
		(
			reservaQuery.data.state === ReservationState.ConfirmedPaymentIncomplete ||
			reservaQuery.data.state === ReservationState.ConfirmedPaymentComplete
		),
	);

	if (authQuery.isPending) {
		return <LoadingState label="Verificando sesión..." />;
	}

	if (!authQuery.data) {
		return <main className="min-h-screen bg-[#f6f4ee] p-8 text-[#202722]">Necesitás iniciar sesión para modificar la reserva.</main>;
	}

	if (reservaQuery.isPending) {
		return <LoadingState label="Cargando reserva..." />;
	}

	if (!reservaQuery.data) {
		return <main className="min-h-screen bg-[#f6f4ee] p-8 text-[#202722]">Reserva no encontrada.</main>;
	}

	if (reservaQuery.data.apartment?.isDisabled) {
		return (
			<main className="min-h-screen bg-[#f6f4ee] p-8 text-[#202722]">
				<Link
					to={`/reservas/${reservaQuery.data.reservationId}`}
					className="pb-4 flex gap-1 items-center text-primary font-medium"
				>
					<ChevronLeft />
					Volver
				</Link>
				<p className="mt-4 max-w-2xl rounded-md border border-[#e8d8c8] bg-[#fffdf9] px-4 py-3 text-sm text-[#68716a]" role="status">
					Este departamento está deshabilitado. No se pueden modificar las fechas de esta reserva.
				</p>
			</main>
		);
	}

	if (reservaQuery.data.hasConflict) {
		return (
			<main className="min-h-screen bg-[#f6f4ee] p-8 text-[#202722]">
				<Link
					to={`/reservas/${reservaQuery.data.reservationId}`}
					className="pb-4 flex gap-1 items-center text-primary font-medium"
				>
					<ChevronLeft />
					Volver
				</Link>
				<p
					className="mt-4 max-w-2xl border-l-2 border-red-700 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800"
					role="status"
				>
					Las fechas seleccionadas ya no se encuentran disponibles, debido a que otro usuario confirmó una reserva durante ese período.
					{/* No podés realizar acciones en esta reserva porque otra persona confirmó fechas que se superponen con las tuyas antes que vos. Contactá al administrador si necesitás ayuda. */}
				</p>
			</main>
		);
	}

	if (reservaQuery.data.state == ReservationState.Cancelled)
		return <main className="min-h-screen bg-[#f6f4ee] p-8 text-[#202722]">
			<Link
				to={`/reservas/${reservaQuery.data.reservationId}`}
				className="pb-4 flex gap-1 items-center text-primary font-medium"
			>
				<ChevronLeft />
				Volver
			</Link>
			No puede modificar una reserva cancelada.
		</main>;

	if (isWithin24HoursOfCheckIn(reservaQuery.data.checkInDate))
		return <main className="min-h-screen bg-[#f6f4ee] p-8 text-[#202722]">
			<Link
				to={`/reservas/${reservaQuery.data.reservationId}`}
				className="pb-4 flex gap-1 items-center text-primary font-medium"
			>
				<ChevronLeft />
				Volver
			</Link>
			No puede modificar una reserva cancelada.
		</main>;

	const payed = reservaQuery.data.payments.reduce((acc, r) => acc + r.amount, 0);

	return (
		<main className="min-h-screen bg-[#f6f4ee] text-[#202722]">
			<section className="mx-auto max-w-6xl px-5 py-8 md:px-8">
				<div className="mb-6 flex flex-wrap items-center justify-between gap-3">
					<div>
						{/* <p className="text-[11px] font-bold uppercase tracking-[.13em] text-[#385347]">Modificar reserva</p>
             */}
						<Link
							to={`/reservas/${reservaQuery.data.reservationId}`}
							className="pb-4 flex gap-1 items-center text-primary font-medium"
						>
							<ChevronLeft />
							Volver
						</Link>
						<h1 className="font-serif text-5xl tracking-tighter text-[#385347]">Reprogramar reserva</h1>
					</div>
					<span className={statusColors(reservaQuery.data.state) + " rounded-full px-2.5 py-1 text-xs font-semibold"}>
						{getReservationStateLabel(reservaQuery.data.state)}
					</span>
				</div>

				<div className="mb-6 rounded-md border border-dashed border-[#c8c2b8] bg-[#fffdf9] p-4 text-sm text-[#68716a]">
					<p>Reserva actual: {formatDate(reservaQuery.data.checkInDate)} — {formatDate(reservaQuery.data.checkOutDate)}</p>
					<p className="mt-1">Monto actual: {originalTotal == null ? "Precio a confirmar" : formatPrice(originalTotal)}</p>
					{/* TODO(G1+G3): habilitar la comparación de montos cuando el backend exponga el total */}
				</div>

				{step === "dates" ? (
					<div className="mx-auto w-full max-w-md rounded-md border border-[#d7d1c7] bg-[#fffdf9] p-3 shadow-sm sm:p-4">
						<ReservationCalendar
							month={month}
							onMonthChange={setMonth}
							startDate={rangeStart}
							endDate={rangeEnd}
							onRangeChange={(startDate, endDate) => {
								setRangeStart(startDate);
								setRangeEnd(endDate);
								setDateSelectionError(null);
							}}
							onResetSelection={() => {
								restoreOriginalDateSelection();
								setDateSelectionError(null);
							}}
							isDateReserved={isReservedDay}
							onRangeConflict={() => {
								restoreOriginalDateSelection();
								setDateSelectionError(null);
							}}
							pricePerNight={reservaQuery.data.apartment?.price ?? 0}
							disabled={isLoadingAvailability || Boolean(availabilityError)}
							resetDisabled={isUnchangedDateRange}
							resetLabel="Restaurar fechas originales"
						/>

						{rangeEnd && isReservedDay(rangeEnd) && (
							<p
								className="mt-3 rounded-md border border-[#d8d5ca] bg-[#f5f2ec] px-3 py-2 text-sm text-[#4d5b55]"
								role="note"
							>
								El día en rojo con borde verde está reservado para el check-in de otra persona y también es el día de salida de tu reserva. Como el día de salida no cuenta como noche de estadía, ambas reservas no se superponen.
							</p>
						)}

						{isLoadingAvailability && (
							<LoadingState
								variant="inline"
								label="Verificando disponibilidad..."
								className="mt-3"
							/>
						)}
						{availabilityError && <p className="mt-3 text-sm text-[#b42318]" role="alert">{availabilityError}</p>}
						{dateSelectionError && <p className="mt-3 text-sm text-[#b42318]" role="alert">{dateSelectionError}</p>}

						<button
							type="button"
							disabled={
								!rangeStart ||
								!rangeEnd ||
								isUnchangedDateRange ||
								isLoadingAvailability ||
								Boolean(availabilityError)
							}
							onClick={handleContinueToPayment}
							className="ui-button ui-button-md ui-button-block mt-4"
						>
							{rangeStart && rangeEnd ? `Continuar con ${selectedDays} ${selectedDays === 1 ? "noche" : "noches"}` : "Seleccioná fechas"}
						</button>
					</div>
				) : step === "payment" ? (
					<div className="rounded-md border border-[#d7d1c7] bg-[#fffdf9] p-5 shadow-sm">
						<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
							<div>
								<p className="text-sm text-[#68716a]">Fechas nuevas</p>
								<p className="font-medium text-[#202722]">{rangeStart && rangeEnd ? `${formatDate(rangeStart)} — ${formatDate(rangeEnd)}` : "Sin fechas"}</p>
							</div>
							<div className="text-right">
								<p className="text-sm text-[#68716a]">Monto a pagar:</p>
								<p className="text-xl font-semibold text-[#202722]">{formatPrice((reservaQuery.data.fullCost - payed) + delta)}</p>
							</div>
						</div>

						{delta > 0 && (
							<div className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
								Se suma {formatPrice(delta)} respecto a la reserva actual.
							</div>
						)}

						{refund > 0 && (
							<div className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
								Se devuelve {formatPrice(refund)} respecto a la reserva actual.
							</div>
						)}

						{paymentError && <p className="mt-3 text-sm text-[#b74f3d]">{paymentError}</p>}

						{!showCardForm ? (
							<button
								type="button"
								onClick={requiresPaidModification ? () => setShowCardForm(true) : handleSaveDates}
								disabled={isProcessingPayment}
								className="ui-button ui-button-md ui-button-block mt-2"
							>
								{requiresPaidModification ? "Continuar al pago" : "Guardar modificación"}
							</button>
						) : (
							<div className="mt-4 max-h-[55vh] overflow-y-auto rounded-md border border-[#e0ded5] bg-[#f8f4ef] p-3">
								{isProcessingPayment ? (
									<div
										className="flex min-h-48 flex-col items-center justify-center gap-3 text-[#385347]"
										role="status"
										aria-live="polite"
									>
										<div className="h-8 w-8 animate-spin rounded-full border-2 border-[#385347] border-t-transparent" />
										<p className="text-sm font-medium">Procesando pago...</p>
									</div>
								) : (
									<CardPayment
										initialization={{
											amount: paymentAmount || Math.max(0, newTotal),
											payer: {
												email: authQuery.data.email,
											},
										}}
										onReady={() => undefined}
										onSubmit={(formData: any) => handlePaymentSubmit(formData)}
										onError={(error: any) => {
											setPaymentError(error?.message ?? "No se pudo inicializar el pago.");
										}}
									/>
								)}
							</div>
						)}

						<div className="mt-4 flex gap-3">
							<button type="button" onClick={() => setStep("dates")} className="ui-link">Volver a fechas</button>
							<button type="button" onClick={() => navigate(`/reservas/${id}`)} className="ui-button ui-button-sm">Cancelar</button>
						</div>
					</div>
				) : step === "success" ? (
					<div className="rounded-md border border-[#d7d1c7] bg-[#fffdf9] p-6 text-center">
						<CheckCircle2 className="mx-auto mb-4 h-14 w-14 text-[#2d6a4f]" />
						<p className="text-lg text-[#202722]">Tu reserva fue modificada correctamente.</p>
						<p className="mt-2 text-sm text-[#68716a]">Se envió la confirmación al correo {userEmail}</p>
						<button type="button" onClick={() => navigate(`/reservas/${id}`)} className="ui-button ui-button-md mt-5">
							Volver al detalle
						</button>
					</div>
				) : null}
			</section>
		</main>
	);
}
