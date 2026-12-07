import { CardPayment, initMercadoPago } from "@mercadopago/sdk-react";
import {
	CheckCircle2,
	CreditCard,
	X,
} from "lucide-react";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ReservationState, type Reserva } from "~/types/Reserva";
import ReservationCalendar, {
	hasReservedDateInRange,
	normalizeDateRange,
} from "~/components/ReservationCalendar";
import api, { API_BASE_URL } from "~/utils/api";
import {
	differenceInCalendarDays,
	parseDateOnly,
	serializeDateOnly,
} from "~/utils/dateOnly";
import { trackedFetch } from "~/utils/requestProgress";
import { useMutation } from "@tanstack/react-query";

interface CalendarioDisponibilidadProps {
	reservas: Reserva[];
	pricePerDay: number;
	apartmentId: string;
	apartmentName?: string;
	apartmentLocation?: string;
	isAuthenticated: boolean;
	onClose: () => void;
	onDateRangeChange?: (checkInDate?: string, checkOutDate?: string) => void;
}

function dateKey(date: Date): string {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function isReserved(day: Date, reservas: Reserva[]): boolean {
	const current = dateKey(day);
	return reservas.some((reserva) => {
		const start = dateKey(parseDateOnly(reserva.checkInDate));
		const end = dateKey(parseDateOnly(reserva.checkOutDate));
		const state = Number(reserva.reservationState);
		return (
			current >= start &&
			current < end &&
			(state === ReservationState.ConfirmedPaymentIncomplete ||
				state === ReservationState.ConfirmedPaymentComplete ||
				state === ReservationState.PaymentPending)
		);
	});
}

function rangeHasReservation(
	start: Date,
	end: Date,
	reservas: Reserva[],
): boolean {
	return hasReservedDateInRange(start, end, (day) => isReserved(day, reservas));
}

export default function CalendarioDisponibilidad({
	reservas,
	pricePerDay,
	apartmentId,
	apartmentName,
	apartmentLocation,
	isAuthenticated,
	onClose,
	onDateRangeChange,
}: CalendarioDisponibilidadProps) {
	const navigate = useNavigate();

	useEffect(() => {
		initMercadoPago("TEST-440e66b5-54b5-49f2-9930-3dd2e1baed8e");
	}, []);

	const [month, setMonth] = useState(
		() => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
	);
	const [userEmail, setUserEmail] = useState("test@gmail.com");
	const [rangeStart, setRangeStart] = useState<Date | undefined>();
	const [rangeEnd, setRangeEnd] = useState<Date | undefined>();
	const [step, setStep] = useState<"dates" | "payment" | "success">("dates");
	const [paymentOption, setPaymentOption] = useState<"deposit" | "full">(
		isAuthenticated ? "deposit" : "full",
	);
	const [showCardForm, setShowCardForm] = useState(false);
	const [isProcessingPayment, setIsProcessingPayment] = useState(false);
	const [paymentError, setPaymentError] = useState<string | null>(null);
	const [paymentStatus, setPaymentStatus] = useState<number | null>(null);
	const [isCreatingReservation, setIsCreatingReservation] = useState(false);
	const [reservationError, setReservationError] = useState<string | null>(null);

	function clearDateSelection() {
		setRangeStart(undefined);
		setRangeEnd(undefined);
		onDateRangeChange?.(undefined, undefined);
	}

	async function handlePaymentSubmit(formData: any): Promise<void> {
		if (!rangeStart || !rangeEnd || !apartmentId) {
			throw new Error("Faltan datos de la reserva.");
		}
		if (paymentOption === "deposit" && !isAuthenticated) {
			throw new Error(
				"La opción de abonar la seña es solo para usuarios logueados.",
			);
		}
		const { startDate, endDate } = normalizeDateRange(rangeStart, rangeEnd);
		if (rangeHasReservation(startDate, endDate, reservas)) {
			const message = "El rango seleccionado incluye fechas que no están disponibles.";
			clearDateSelection();
			setStep("dates");
			setPaymentError(null);
			setReservationError(message);
			throw new Error(message);
		}

		setIsProcessingPayment(true);
		setPaymentError(null);
		setPaymentStatus(null);

		try {
			const response = await trackedFetch(
				`${API_BASE_URL}/api/Payment/process_card_payment/${apartmentId}`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
					},
					credentials: "include",
					body: JSON.stringify({
						...formData,
						checkInDate: serializeDateOnly(startDate),
						checkOutDate: serializeDateOnly(endDate),
						paymentOption,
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
				const message =
					data?.message ??
					data?.error ??
					data?.title ??
					"No se pudo procesar el pago.";

				throw new Error(message);
			}

			const normalizedStatus = Number(
				data?.paymentStatus ?? data?.status ?? data?.payment_status ?? 0,
			);

			setUserEmail(data.email);
			setPaymentStatus(normalizedStatus);

			if (normalizedStatus === 2) {
				setStep("success");
				return;
			}

			if (normalizedStatus === 1) {
				throw new Error(
					"Pago pendiente. Mercado Pago continuará el proceso y te avisará cuando se confirme.",
				);
			}

			if (normalizedStatus === 4) {
				throw new Error(
					"El pago fue rechazado. Verificá los datos de tu tarjeta.",
				);
			}

			if (normalizedStatus === 5) {
				throw new Error("El pago fue cancelado.");
			}

			throw new Error("El backend respondió un estado de pago no reconocido.");
		} catch (error) {
			setPaymentError(
				error instanceof Error ? error.message : "Error al procesar el pago.",
			);

			// Importante: re-lanzar para que el SDK de Mercado Pago pueda cerrar la animación
			throw error;
		} finally {
			setIsProcessingPayment(false);
		}
	}

	const selectedDays =
		rangeStart && rangeEnd
			? Math.abs(differenceInCalendarDays(rangeStart, rangeEnd))
			: 0;
	const total = selectedDays * pricePerDay;
	const deposit = total * 0.1;
	const paymentAmount = paymentOption === "deposit" ? deposit : total;
	const formatPrice = (value: number) =>
		`$${value.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;

	const createReservationMutation = useMutation({
		mutationFn: async ({
			startDay,
			endDay,
		}: {
			startDay: Date;
			endDay: Date;
		}) => {
			const response = await api.post("/api/reservation/with_auth", {
				apartmentId: apartmentId,
				checkInDate: serializeDateOnly(startDay),
				checkOutDate: serializeDateOnly(endDay),
			});
			return response.data;
		},
		onSuccess: (data) => {
			setIsCreatingReservation(false);
			setReservationError(null);
			toast.success("Reserva creada exitosamente.");
			navigate("/reservas/" + data.id);
		},
		onError: (error) => {
			setIsCreatingReservation(false);
			setReservationError(
				error instanceof Error ? error.message : "No se pudo crear la reserva.",
			);
		},
	});

	function confirmDates() {
		if (!rangeStart || !rangeEnd) return;

		const { startDate, endDate } = normalizeDateRange(rangeStart, rangeEnd);
		if (rangeHasReservation(startDate, endDate, reservas)) {
			setReservationError("El rango seleccionado incluye fechas que no están disponibles.");
			clearDateSelection();
			return;
		}

		if (isAuthenticated) {
			setIsCreatingReservation(true);
			setReservationError(null);
			createReservationMutation.mutate({
				startDay: startDate,
				endDay: endDate,
			});
			return;
		}

		setStep("payment");
	}

	return (
		<div
			className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-[#202722]/35 p-4"
			onClick={onClose}
		>
			<section
				className={`ui-border w-full ${step == "dates" ? "max-w-md" : "max-w-3xl"} max-h-[90vh] overflow-y-auto rounded-md bg-[#fffdf9] p-4 shadow-[0_8px_24px_rgba(32,39,34,0.12)] sm:p-5`}
				onClick={(event) => event.stopPropagation()}
				aria-labelledby="availability-title"
				role="dialog"
				aria-modal="true"
			>
				<div className="flex items-start justify-between gap-3">
					<div>
						<p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#e28b68]">
							{step === "dates"
								? "Disponibilidad"
								: step == "payment"
									? "Forma de pago"
									: "Estado"}
						</p>
						<h2
							id="availability-title"
							className="mt-1 font-serif text-2xl tracking-[-0.05em] text-[#385347]"
						>
							{step === "dates"
								? "Elegí tus fechas"
								: step == "payment"
									? "Completá tu reserva"
									: "Pago completado"}
						</h2>
					</div>
					<button
						type="button"
						onClick={onClose}
						className="ui-icon-button p-1.5 text-[#68716a] hover:text-[#385347]"
						aria-label="Cerrar calendario"
					>
						<X size={18} />
					</button>
				</div>

				{step === "dates" ? (
					<>
						<ReservationCalendar
							month={month}
							onMonthChange={setMonth}
							startDate={rangeStart}
							endDate={rangeEnd}
							onRangeChange={(startDate, endDate) => {
								setRangeStart(startDate);
								setRangeEnd(endDate);
								onDateRangeChange?.(
									startDate ? serializeDateOnly(startDate) : undefined,
									endDate ? serializeDateOnly(endDate) : undefined,
								);
								setReservationError(null);
							}}
							isDateReserved={(date) => isReserved(date, reservas)}
							onRangeConflict={() => {
								clearDateSelection();
								setReservationError(null);
							}}
							pricePerNight={pricePerDay}
						/>

						{reservationError && (
							<p className="mt-3 text-sm text-[#b74f3d]" role="alert">
								{reservationError}
							</p>
						)}
						<button
							type="button"
							disabled={
								!rangeStart ||
								!rangeEnd ||
								isCreatingReservation ||
								(rangeStart &&
									rangeEnd &&
									rangeHasReservation(
										rangeStart,
										rangeEnd,
										reservas,
									))
							}
							onClick={confirmDates}
							className="ui-button ui-button-md ui-button-block mt-4"
						>
							{isCreatingReservation
								? "Creando reserva..."
								: rangeStart && rangeEnd
									? `Reservar ${selectedDays} ${selectedDays === 1 ? "noche" : "noches"}`
									: "Reservar noches"}
						</button>
					</>
				) : step == "payment" ? (
					<div className="mt-5">
						<p className="text-sm text-[#4d5b55]">
							{selectedDays} {selectedDays === 1 ? "noche" : "noches"} · Total:{" "}
							<strong>{formatPrice(total)}</strong>
						</p>

						<div className="mt-4 space-y-2">
							<button
								type="button"
								disabled={!isAuthenticated}
								onClick={() => {
									setPaymentOption("deposit");
									setShowCardForm(false);
								}}
								className={`flex w-full items-center justify-between rounded-md border p-3 text-left transition ${paymentOption === "deposit" ? "border-[#385347] bg-[#edf2e8]" : "border-[#e0ded5] bg-white hover:border-[#bfc5b9]"} disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:border-[#e0ded5]`}
								aria-describedby="deposit-login-message"
							>
								<span className="flex items-center gap-3">
									<CreditCard size={18} className="text-[#e28b68]" />
									<span>
										<strong className="block text-sm text-[#385347]">
											Abonar seña
										</strong>
										<small className="text-xs text-[#68716a]">
											10% · {formatPrice(deposit)}
										</small>
									</span>
								</span>
								<span className="h-4 w-4 border border-[#385347] p-0.5">
									{paymentOption === "deposit" && (
										<span className="block h-full w-full bg-[#385347]" />
									)}
								</span>
							</button>
							{!isAuthenticated && (
								<p
									id="deposit-login-message"
									className="text-xs text-[#b74f3d]"
								>
									La opción de abonar la seña es solo para usuarios logueados.{" "}
									<Link
										to="/register"
										state={{
											returnTo: "/reserva",
											reservation: {
												apartmentId,
												apartmentName,
												apartmentLocation,
												pricePerDay,
												checkInDate: rangeStart ? serializeDateOnly(rangeStart) : undefined,
												checkOutDate: rangeEnd ? serializeDateOnly(rangeEnd) : undefined,
											},
										}}
										className="font-semibold underline"
									>
										Registrate
									</Link>
									{" o "}
									<Link
										to="/login"
										state={{
											returnTo: "/reserva",
											reservation: {
												apartmentId,
												apartmentName,
												apartmentLocation,
												pricePerDay,
												checkInDate: rangeStart ? serializeDateOnly(rangeStart) : undefined,
												checkOutDate: rangeEnd ? serializeDateOnly(rangeEnd) : undefined,
											},
										}}
										className="font-semibold underline"
									>
										iniciá sesión
									</Link>
								</p>
							)}

							<button
								type="button"
								onClick={() => {
									setPaymentOption("full");
									setShowCardForm(false);
								}}
								className={`flex w-full items-center justify-between rounded-md border p-3 text-left transition ${paymentOption === "full" ? "border-[#385347] bg-[#edf2e8]" : "border-[#e0ded5] bg-white hover:border-[#bfc5b9]"}`}
							>
								<span className="flex items-center gap-3">
									<CreditCard size={18} className="text-[#e28b68]" />
									<span>
										<strong className="block text-sm text-[#385347]">
											Abonar monto completo
										</strong>
										<small className="text-xs text-[#68716a]">
											100% · {formatPrice(total)}
										</small>
									</span>
								</span>
								<span className="h-4 w-4 border border-[#385347] p-0.5">
									{paymentOption === "full" && (
										<span className="block h-full w-full bg-[#385347]" />
									)}
								</span>
							</button>
						</div>

						{paymentError && (
							<p className="mt-3 text-sm text-[#b74f3d]">{paymentError}</p>
						)}

						{!showCardForm ? (
							<button
								type="button"
								onClick={() => setShowCardForm(true)}
								disabled={isProcessingPayment}
								className="ui-button ui-button-md ui-button-block mt-4"
							>
								Continuar al pago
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
											amount: paymentAmount,
										}}
										onReady={() => undefined}
										onSubmit={(formData: any) => handlePaymentSubmit(formData)}
										onError={(error: any) => {
											setPaymentError(
												error?.message ?? "No se pudo inicializar el pago.",
											);
										}}
									/>
								)}
							</div>
						)}

						{paymentStatus !== null && paymentStatus === 2 && (
							<p className="mt-3 text-center text-sm font-semibold text-[#2d6a4f]">
								Pago aprobado correctamente.
							</p>
						)}

						<button
							type="button"
							onClick={() => setStep("dates")}
							className="mt-2 w-full py-2 text-xs font-semibold text-[#385347]"
						>
							Volver a elegir fechas
						</button>
					</div>
				) : step == "success" ? (
					<div className="mt-4 ">
						<div className="p-5 py-7 text-center mb-4 w-full flex flex-col items-center  text-[#68716a]">
							<CheckCircle2 className="text-primary w-15 h-15 pb-3" />
							<p>
								Ingrese a su buzon en {userEmail} para ver el comprobante de
								esta reserva. Si quiere cancelarla, comuniquese con el emisor.
							</p>
						</div>
						<button
							type="button"
							onClick={onClose}
							className="ui-button ui-button-md ui-button-block bg-primary text-primary-foreground"
						>
							Listo
						</button>
					</div>
				) : (
					"Error"
				)}
			</section>
		</div>
	);
}
