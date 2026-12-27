import { CardPayment, initMercadoPago } from "@mercadopago/sdk-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import ConfirmReservationCancellationModal from "~/components/ConfirmReservationCancellationModal";
import LoadingState from "~/components/LoadingState";
import { useAuthentication } from "~/components/NavegacionUsuario";
import { RESERVATION_STATE_LABEL } from "~/types/reservationState";
import api, { cancelReservation } from "~/utils/api";
import { ReservationState } from "~/types/Reserva";
import { PaymentStatus, type ReservationDetail } from "~/types/ReservationDetail";
import { trackedFetch } from "~/utils/requestProgress";
import { ChevronLeft, SquareArrowOutUpRight } from "lucide-react";
import {
	differenceInCalendarDays,
	formatDateOnly,
	isPastDateOnly,
	isWithin24HoursOfCheckIn,
	parseDateOnly,
	serializeDateOnly,
} from "~/utils/dateOnly";

const apiBaseUrl = import.meta.env.VITE_API_URL;
const paymentEndpoints = {
	deposit: "process_sign_payment",
	full: "process_card_payment",
	rest: "process_rest_payment",
} as const;

type PaymentOption = keyof typeof paymentEndpoints;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function parseReservationState(value: unknown): ReservationState | undefined {
	if (typeof value === "number" && isReservationState(value)) return value;
	if (typeof value !== "string") return undefined;

	const matchingEntry = Object.entries(ReservationState).find(
		([name, state]) =>
			typeof state === "number" &&
			(name.toLowerCase() === value.toLowerCase() || String(state) === value),
	);
	return matchingEntry && isReservationState(matchingEntry[1])
		? matchingEntry[1]
		: undefined;
}

function isReservationState(value: unknown): value is ReservationState {
	return typeof value === "number" && Object.values(ReservationState).includes(value);
}

function formatDate(value: string) {
	return formatDateOnly(value, {
		day: "numeric",
		month: "long",
	});
}

function formatPrice(value: number) {
	return `$${value.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
}

function formatPaymentDate(value: string) {
	return new Intl.DateTimeFormat("es-AR", {
		day: "numeric",
		month: "long",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	}).format(new Date(value));
}

function getPaymentStatusLabel(status: PaymentStatus) {
	const labels: Record<PaymentStatus, string> = {
		[PaymentStatus.Pending]: "Pendiente",
		[PaymentStatus.Approved]: "Aprobado",
		[PaymentStatus.InProcess]: "En proceso",
		[PaymentStatus.Rejected]: "Rechazado",
		[PaymentStatus.Cancelled]: "Cancelado",
		[PaymentStatus.Refunded]: "Reembolsado",
		[PaymentStatus.ChargedBack]: "Contracargo",
		[PaymentStatus.InMediation]: "En mediación",
	};

	return labels[status] ?? `Desconocido (${status})`;
}

function getReservationStateLabel(state?: ReservationState) {
	return RESERVATION_STATE_LABEL[state!] ?? "No confirmada";
}

function getReservationStateClass(state?: ReservationState) {
	switch (state) {
		case ReservationState.ConfirmedPaymentComplete:
			return "border-blue-200 bg-blue-50 text-emerald-800";
		case ReservationState.ConfirmedPaymentIncomplete:
			return "border-blue-200 bg-blue-50 text-emerald-800";
		case ReservationState.Cancelled:
			return "border-red-200 bg-red-50 text-red-800";
		default:
			return "bg-[#edf2e8] text-[#385347] border-[#d7ded1]";
	}
}

export function meta() {
	return [{ title: "Reserva | Reservas Moreno" }];
}

function ReservationCardPaymentForm({
	amount,
	option,
	reservation,
	userEmail,
	onSubmit,
	onError,
}: {
	amount: number;
	option: PaymentOption;
	reservation: ReservationDetail;
	userEmail: string;
	onSubmit: (
		formData: any,
		option: PaymentOption,
		reservation: ReservationDetail,
	) => Promise<void>;
	onError: (message: string) => void;
}) {
	const initialization = useMemo(() => ({
		amount,
		payer: {
			email: userEmail,
		},
	}), [amount, userEmail]);
	const customization = useMemo(
		() =>
			option === "full"
				? { paymentMethods: { minInstallments: 1, maxInstallments: 1 } }
				: undefined,
		[option],
	);
	const handleSubmit = useCallback(
		(formData: any) => onSubmit(formData, option, reservation),
		[onSubmit, option, reservation],
	);
	const handleError = useCallback(
		(error: unknown) => {
			const message =
				isRecord(error) && typeof error.message === "string"
					? error.message
					: null;
			onError(
				message === "empty_installments"
					? "Mercado Pago no ofreció una opción de pago en una cuota para esta tarjeta y este importe. Probá con otra tarjeta."
					: message ?? "No se pudo inicializar el pago.",
			);
		},
		[onError],
	);

	return (
		<CardPayment
			initialization={initialization}
			customization={customization}
			onSubmit={handleSubmit}
			onError={handleError}
		/>
	);
}

export default function ReservaPage() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { id } = useParams();
	const authQuery = useAuthentication();
	const [paymentOption, setPaymentOption] = useState<"deposit" | "full" | "rest">("full");
	const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
	const [showCardForm, setShowCardForm] = useState(false);
	const [isProcessingPayment, setIsProcessingPayment] = useState(false);
	const [paymentError, setPaymentError] = useState<string | null>(null);
	const [paymentApproved, setPaymentApproved] = useState(false);
	const [reservationStateOverride, setReservationStateOverride] = useState<{
		reservationId: string;
		state: ReservationState;
	} | null>(null);
	const reservationQuery = useQuery<ReservationDetail>({
		queryKey: ["reservation-detail", id],
		queryFn: async () => {
			const { data } = await api.get(`/api/reservation/${id}`);
			return data;
		},
		enabled: Boolean(id),
		retry: 2,
		retryDelay: (attempt) => (attempt + 1) * 500,
		refetchInterval: 30_000,
	});
	const cancelMutation = useMutation({
		mutationFn: cancelReservation,
		meta: { silent: true },
		onSuccess: async () => {
			setIsCancelDialogOpen(false);
			toast.success("La reserva se canceló correctamente.");
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["my-reservations"] }),
				queryClient.invalidateQueries({ queryKey: ["reservation-detail", id] }),
			]);
		},
		onError: (error) => {
			toast.error(
				error instanceof Error
					? error.message
					: "No se pudo cancelar la reserva.",
			);
		},
	});

	const reservation = reservationQuery.data;
	const refetchReservation = reservationQuery.refetch;
	useEffect(() => {
		if (!reservation?.hasConflict && !reservation?.apartment?.isDisabled) return;
		setIsCancelDialogOpen(false);
		setShowCardForm(false);
		setPaymentError(null);
	}, [reservation?.hasConflict, reservation?.apartment?.isDisabled]);

	const handlePaymentSubmit = useCallback(
		async (
			formData: any,
			option: PaymentOption,
			activeReservation: ReservationDetail,
		): Promise<void> => {
			if (reservationQuery.data?.apartment?.isDisabled) {
				const message = "Este departamento está deshabilitado. No se pueden realizar pagos desde aquí.";
				setPaymentError(message);
				throw new Error(message);
			}
			setIsProcessingPayment(true);
			setPaymentError(null);
			setPaymentApproved(false);

			try {
				const response = await trackedFetch(
					`${apiBaseUrl.replace(/\/$/, "")}/api/Payment/${paymentEndpoints[option]}/${option === "rest" ? activeReservation.reservationId : activeReservation.apartmentId}`,
					{
						method: "POST",
						headers: { "Content-Type": "application/json" },
						credentials: "include",
						body: JSON.stringify({
							...formData,
							reservationId: activeReservation.reservationId,
							checkInDate: serializeDateOnly(
								parseDateOnly(activeReservation.checkInDate),
							),
							checkOutDate: serializeDateOnly(
								parseDateOnly(activeReservation.checkOutDate),
							),
							paymentOption: option,
							isModification: false,
						}),
					},
				);

				const rawText = await response.text();
				let data: Record<string, unknown> = {};
				if (rawText) {
					try {
						const parsed: unknown = JSON.parse(rawText);
						if (isRecord(parsed)) data = parsed;
						else data = { message: rawText };
					} catch {
						data = { message: rawText };
					}
				}

				if (!response.ok) {
					const message = [data.message, data.error, data.title].find(
						(value): value is string => typeof value === "string",
					);
					throw new Error(message ?? "No se pudo procesar el pago.");
				}

				const status = Number(
					data.paymentStatus ?? data.status ?? data.payment_status ?? 0,
				);
				if (status === 2) {
					setPaymentApproved(true);
					const nextState =
						parseReservationState(data.state) ??
						(option === "deposit"
							? ReservationState.ConfirmedPaymentIncomplete
							: ReservationState.ConfirmedPaymentComplete);
					setReservationStateOverride({
						reservationId: activeReservation.reservationId,
						state: nextState,
					});
					void refetchReservation();
					return;
				}
				if (status === 1) {
					throw new Error(
						"Pago pendiente. Mercado Pago continuará el proceso y te avisará cuando se confirme.",
					);
				}
				if (status === 4) {
					throw new Error("El pago fue rechazado. Verificá los datos de tu tarjeta.");
				}
				if (status === 5) {
					throw new Error("El pago fue cancelado.");
				}
				throw new Error("El backend respondió un estado de pago no reconocido.");
			} catch (error) {
				setPaymentError(
					error instanceof Error ? error.message : "Error al procesar el pago.",
				);
				throw error;
			} finally {
				setIsProcessingPayment(false);
			}
		},
		[refetchReservation, reservationQuery.data?.apartment?.isDisabled],
	);

	useEffect(() => {
		initMercadoPago(import.meta.env.VITE_MP_PUBLIC_KEY);
	}, []);

	if (!id) {
		return (
			<main className="min-h-screen bg-[#f6f4ee] p-8 text-[#202722]">
				<p>Falta el identificador de la reserva.</p>
				<Link className="ui-text-link" to="/">
					Volver al inicio
				</Link>
			</main>
		);
	}

	if (reservationQuery.isPending) {
		return <LoadingState label="Cargando reserva..." />;
	}

	if (reservationQuery.isError || !reservation) {
		return (
			<main className="min-h-screen bg-[#f6f4ee] p-8 text-[#202722]">
				<p>No se pudo cargar la reserva.</p>
				<Link className="ui-text-link" to="/reservas">
					Volver a mis reservas
				</Link>
			</main>
		);
	}

	const activeReservation =
		reservationStateOverride?.reservationId === reservation.reservationId
			? { ...reservation, state: reservationStateOverride.state }
			: reservation;
	const reservationState = activeReservation.state;
	const isApartmentDisabled = activeReservation.apartment?.isDisabled === true;
	const total = activeReservation.fullCost;
	const deposit = total * 0.1;
	const paidAmount = activeReservation.payments.reduce(
		(amount, payment) => amount + payment.amount,
		0,
	);
	const remaining = Math.max(0, total - paidAmount);
	const canPayDeposit =
		!isApartmentDisabled &&
		!reservation.hasConflict &&
		reservationState === ReservationState.NotConfirmed;
	const canPayFull =
		!isApartmentDisabled &&
		!reservation.hasConflict &&
		reservationState === ReservationState.NotConfirmed;
	const canPayRest =
		!isApartmentDisabled &&
		!reservation.hasConflict &&
		reservationState === ReservationState.ConfirmedPaymentIncomplete;
	const canCancel =
		!reservation.hasConflict &&
		reservationState === ReservationState.NotConfirmed;
	const showCompleteInfoOnly =
		reservationState === ReservationState.ConfirmedPaymentComplete;

	function closePaymentForm() {
		setShowCardForm(false);
		setPaymentError(null);
		setPaymentApproved(false);
	}

	function renderPaymentOptionCard({
		title,
		description,
		option,
		amount,
	}: {
		title: string;
		description: string;
		option: PaymentOption;
		amount: number;
	}) {
		return (
			<article className="flex flex-col rounded-sm border border-[#d7d1c7] shadow-sm bg-[#fffdf9] p-5">
				<div className="flex items-start justify-between gap-4">
					<div>
						<h3 className="font-serif text-2xl font-normal text-[#385347]">{title}</h3>
						<p className="mt-1 text-sm leading-6 text-[#68716a]">{description}</p>
					</div>
					<p className="shrink-0 text-lg font-semibold text-[#385347]">{formatPrice(amount)}</p>
				</div>
				{showCardForm && paymentOption === option && !paymentApproved ? (
					<div className="mt-5 border-t border-[#e8e4da] pt-4">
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
							<>
								<div className="mb-3 flex justify-end">
									<button
										type="button"
										onClick={closePaymentForm}
										className="ui-icon-button p-1.5"
										aria-label="Cerrar formulario de pago"
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											strokeWidth="2"
											className="h-4 w-4"
										>
											<path d="M18 6L6 18M6 6l12 12" />
										</svg>
									</button>
								</div>
								{authQuery.isPending ? (
									<p className="py-6 text-center text-sm text-[#68716a]" role="status">
										Cargando los datos de tu cuenta...
									</p>
								) : authQuery.isError ? (
									<p className="py-6 text-sm text-[#b74f3d]" role="alert">
										No se pudo cargar el email de tu cuenta.{" "}
										<button
											type="button"
											onClick={() => void authQuery.refetch()}
											className="font-semibold underline"
										>
											Reintentar
										</button>
									</p>
								) : (
									<ReservationCardPaymentForm
										amount={amount}
										option={option}
										reservation={activeReservation}
										userEmail={authQuery.data?.email ?? ""}
										onSubmit={handlePaymentSubmit}
										onError={setPaymentError}
									/>
								)}
							</>
						)}
					</div>
				) : (
					<button
						type="button"
						onClick={() => {
							setPaymentOption(option);
							setPaymentError(null);
							setPaymentApproved(false);
							setShowCardForm(true);
						}}
						className="ui-button ui-button-sm mt-5 self-start"
					>
						{option == "rest" ? "Completar pago" : "Confirmar reserva"}
					</button>
				)}
			</article>
		);
	}

	// to check if user can edit reservation 
	const isInPast = isPastDateOnly(reservation.checkOutDate);
	const nights = differenceInCalendarDays(
		parseDateOnly(reservation.checkInDate),
		parseDateOnly(reservation.checkOutDate),
	);

	return (
		<main className="min-h-screen bg-[#f6f4ee] text-[#202722]">
			<section className="mx-auto max-w-7xl px-5 pt-8 md:px-8 md:pt-12">
				<Link
					to="/reservas"
					className="mb-7 pb-4 flex gap-1 items-center text-primary font-medium"
				// className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-[#385347]"
				>
					<ChevronLeft />
					Mis reservas
				</Link>

				<div className="mb-6 flex flex-wrap items-center justify-between gap-3">
					<div>
						<p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#de8061]">Detalle de reserva</p>
						<h1 className="mt-1 font-serif text-4xl font-normal tracking-[-0.04em] text-[#385347] md:text-5xl">
							Tu estadía
						</h1>
					</div>
					<span
						className={`inline-flex rounded-full border px-3 py-1.5 text-sm font-semibold ${getReservationStateClass(reservationState)}`}
					>
						{getReservationStateLabel(reservationState)}
					</span>
				</div>

				{isApartmentDisabled && (
					<div
						className="mb-6 rounded-md border border-[#a84032] bg-red-50 px-5 py-4 text-[#7f2f25]"
						role="alert"
					>
						<p className="font-bold">Departamento deshabilitado</p>
						<p className="mt-1 text-sm leading-6">
							No se pueden realizar pagos, cancelar ni modificar esta reserva mientras el administrador mantenga el bloqueo.
							Los datos de la reserva y el historial de pagos siguen disponibles para consulta.
						</p>
					</div>
				)}

				<div className="overflow-hidden rounded-sm border border-[#d7d1c7] shadow-sm bg-[#fffdf9]">
					<div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e8e4da] px-5 py-5 md:px-7">
						<div>
							<p className="text-xs font-bold uppercase tracking-[0.12em] text-[#68716a]">Alojamiento</p>
							<Link
								to={`/departamento/${activeReservation.apartmentId}`}
								className="mt-1 inline-flex items-center gap-2 font-serif text-2xl text-[#385347]"
							>
								{activeReservation.apartment?.name ?? "Departamento no disponible"}
								<SquareArrowOutUpRight size={16} />
							</Link>
						</div>
						<div className="text-left sm:text-right">
							<p className="text-xs font-bold uppercase tracking-[0.12em] text-[#68716a]">Total de la estadía</p>
							<p className="mt-1 text-2xl font-semibold tracking-tight text-[#385347]">{formatPrice(total)}</p>
							<p className="text-sm text-[#68716a]">{nights} noche{nights === 1 ? "" : "s"}</p>
						</div>
					</div>
					<div className="grid gap-5 px-5 py-5 sm:grid-cols-2 md:px-7">
						<div>
							<p className="text-xs font-bold uppercase tracking-[0.12em] text-[#68716a]">Ingreso</p>
							<p className="mt-1 text-lg font-semibold text-[#202722]">{formatDate(activeReservation.checkInDate)}</p>
						</div>
						<div>
							<p className="text-xs font-bold uppercase tracking-[0.12em] text-[#68716a]">Salida</p>
							<p className="mt-1 text-lg font-semibold text-[#202722]">{formatDate(activeReservation.checkOutDate)}</p>
						</div>
					</div>
				</div>

				{reservation.hasConflict ? (
					<p
						className="mt-4 border-l-2 border-red-700 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800"
						role="status"
					>
						Las fechas seleccionadas ya no se encuentran disponibles, debido a que otro usuario confirmó una reserva durante ese período.
						{/* No podés realizar acciones en esta reserva porque otra persona confirmó fechas que se superponen con las tuyas antes que vos. Contactá al administrador si necesitás ayuda. */}
					</p>
				) : (reservationState === ReservationState.NotConfirmed && !reservation.apartment?.isDisabled) ? (
					<p className="mt-4 border-l-2 border-[#de8061] bg-[#f1ece2] px-4 py-3 text-sm leading-6 text-[#59645d]">
						La reserva se confirma al completar el pago. Hasta entonces, las fechas podrían ser reservadas y confirmadas por otra persona.
					</p>
				) : null}

				{showCompleteInfoOnly ? (
					<div className="mt-6 grid gap-4 rounded-sm border border-[#d7ded1] bg-[#edf2e8] p-5 sm:grid-cols-3">
						<div>
							<p className="text-xs font-bold uppercase tracking-[0.12em] text-[#68716a]">Total</p>
							<p className="mt-1 font-semibold text-[#385347]">{formatPrice(total)}</p>
						</div>
						{reservation.payments.some((payment) => payment.isSign) && (
							<div>
								<p className="text-xs font-bold uppercase tracking-[0.12em] text-[#68716a]">Seña pagada</p>
								<p className="mt-1 font-semibold text-[#385347]">{formatPrice(deposit)}</p>
							</div>
						)}
						<div>
							<p className="text-xs font-bold uppercase tracking-[0.12em] text-[#68716a]">Saldo restante</p>
							<p className="mt-1 font-semibold text-[#385347]">{formatPrice(remaining)}</p>
						</div>
					</div>
				) : isInPast ? (
					<div className="mt-6 border border-[#e0ded5] bg-[#fffdf9] px-5 py-4 text-sm text-[#68716a]">
						No se pueden agregar pagos a una reserva pasada
					</div>
				) : isApartmentDisabled ? (
					<div
						className="mt-6 rounded-sm border border-[#d8b8b2] bg-red-50 px-5 py-4 text-sm text-[#7f2f25]"
						aria-disabled="true"
					>
						Los pagos están deshabilitados para esta reserva mientras el departamento esté bloqueado.
					</div>
				) : canPayDeposit || canPayFull || canPayRest ? (
					<>
						<div className="mb-4 mt-8">
							<h2 className="font-serif text-3xl font-normal tracking-[-0.03em] text-[#385347]">
								{canPayRest ? "Completar el pago" : "Elegí cómo pagar"}
							</h2>
							<p className="mt-1 text-sm text-[#68716a]">
								Para pagar en efectivo o coordinar otra forma de pago, contactate con el administrador.
							</p>
						</div>
						<div className="grid items-start gap-4 md:grid-cols-2">
							{canPayDeposit &&
								renderPaymentOptionCard({
									title: "Pagar seña",
									description:
										"Confirmá la reserva con el 10% y aboná el saldo más adelante.",
									option: "deposit",
									amount: deposit,
								})}
							{canPayFull &&
								renderPaymentOptionCard({
									title: "Pagar todo",
									description: "Confirmá la reserva abonando el total ahora.",
									option: "full",
									amount: total,
								})}
							{canPayRest && renderPaymentOptionCard({
								title: "Pagar resto",
								description: "Completá el pago pendiente de la reserva.",
								option: "rest",
								amount: total,
							})}
						</div>
					</>
				) : (
					<div className="mt-6 border border-[#e0ded5] bg-[#fffdf9] px-5 py-4 text-sm text-[#68716a]">
						No hay forma de pago disponible para esta reserva.
					</div>
				)}

				{(paymentError || paymentApproved) && (
					<p className={`mt-4 text-sm ${paymentError ? "text-[#b74f3d]" : "font-semibold text-[#2d6a4f]"}`} role={paymentError ? "alert" : "status"}>
						{paymentError ?? "Pago aprobado correctamente."}
					</p>
				)}
				<div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-[#dddacf] pt-5">
					{!reservation.hasConflict &&
						reservation.state !== ReservationState.Cancelled &&
						!isWithin24HoursOfCheckIn(reservation.checkInDate) && (
							isApartmentDisabled ? (
								<button type="button" disabled className="ui-button ui-button-md cursor-not-allowed opacity-50">
									Reprogramar reserva
								</button>
							) : (
								<Link
									type="button"
									to={`/reservas/${id}/modificar`}
									className="ui-button ui-button-md"
								>
									Reprogramar reserva
								</Link>
							)
						)}
					{canCancel && !isWithin24HoursOfCheckIn(reservation.checkInDate) && (
						<button
							type="button"
							onClick={() => {
								if (!isApartmentDisabled) setIsCancelDialogOpen(true);
							}}
							disabled={isApartmentDisabled || cancelMutation.isPending}
							className="ui-button ui-button-md border-[#b74f3d] text-[#a84032] hover:border-[#a84032] disabled:cursor-not-allowed disabled:opacity-50"
						>
							Cancelar reserva
						</button>
					)}
				</div>

				<section
					aria-labelledby="reservation-payments-title"
					className="mt-9 pt-6"
				>
					<div className="flex flex-wrap items-baseline justify-between gap-3">
						<h2
							id="reservation-payments-title"
							className="font-serif text-3xl font-normal tracking-[-0.03em] text-[#385347]"
						>
							Historial de pagos
						</h2>
						<p className="text-sm text-[#68716a]">
							{activeReservation.payments.length}{" "}
							{activeReservation.payments.length === 1 ? "pago registrado" : "pagos registrados"}
						</p>
					</div>
					{activeReservation.payments.length > 0 ? (
						<ul className="mt-4 divide-y divide-[#e8e4da] border-y border-[#e8e4da]">
							{activeReservation.payments.map((payment) => (
								<li
									key={payment.id}
									className="flex flex-wrap items-center justify-between gap-4 py-4"
								>
									<div>
										<div className="font-semibold text-[#202722] flex items-center gap-2">
											{formatPrice(Math.abs(payment.amount))}
											{
												payment.isRefund &&
												<span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-800">Reembolso</span>
											}
										</div>
										<p className="mt-1 text-sm text-[#68716a]">
											{formatPaymentDate(payment.paymentDate)}
										</p>
										{
											payment.isRefund &&
											<p className="mt-1 text-sm text-[#68716a] font-medium">
												El reembolo de este monto puede no reflejarse de manera inmediata. Ante cualquier consulta o inconveniente, comuníquese con el administrador.
											</p>
										}
										{
											!payment.isRefund &&
											<p className="mt-1 text-sm text-[#68716a] font-medium">
												{payment.isManual ? "Pago manual" : "Pago en línea"}
												{payment.isSign ? " · Seña" : ""}
											</p>
										}
									</div>
									<span className="rounded-full bg-[#edf2e8] px-3 py-1 text-xs font-semibold text-[#385347]">
										{getPaymentStatusLabel(payment.paymentStatus)}
									</span>
								</li>
							))}
						</ul>
					) : (
						<p className="mt-4 text-sm text-[#68716a]">
							Todavía no hay pagos registrados para esta reserva.
						</p>
					)}
				</section>
				<ConfirmReservationCancellationModal
					isOpen={isCancelDialogOpen && !reservation.hasConflict && !isApartmentDisabled}
					isPending={cancelMutation.isPending}
					onClose={() => setIsCancelDialogOpen(false)}
					onConfirm={() => {
						if (
							!reservation.hasConflict &&
							!isApartmentDisabled &&
							confirm("Cancelar reserva?")
						) {
							cancelMutation.mutate(activeReservation.reservationId);
						}
					}}
				/>
			</section>

		</main>
	);
}
