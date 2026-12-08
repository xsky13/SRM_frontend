import { CardPayment, initMercadoPago } from "@mercadopago/sdk-react";
import {
	CheckCircle2,
	ChevronLeft,
	CreditCard,
	X,
} from "lucide-react";
import { toast } from "sonner";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useBodyScrollLock } from "~/hooks/useBodyScrollLock";
import { ReservationState, type Reserva } from "~/types/Reserva";
import ReservationCalendar, {
	hasReservedDateInRange,
	normalizeDateRange,
} from "~/components/ReservationCalendar";
import api from "~/utils/api";
import {
	differenceInCalendarDays,
	parseDateOnly,
	serializeDateOnly,
} from "~/utils/dateOnly";
import { trackedFetch } from "~/utils/requestProgress";
import { useMutation, useQuery } from "@tanstack/react-query";

interface CalendarioDisponibilidadProps {
	reservas: Reserva[];
	pricePerDay: number;
	apartmentId: string;
	apartmentName?: string;
	apartmentLocation?: string;
	isAuthenticated: boolean;
	onClose: () => void;
}

const apiBaseUrl = import.meta.env.VITE_API_URL;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function getPayerEmail(formData: unknown): string | null {
	if (!isRecord(formData) || !isRecord(formData.payer)) return null;
	const email = formData.payer.email;
	return typeof email === "string" && email.trim() ? email.trim() : null;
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
}: CalendarioDisponibilidadProps) {
	const navigate = useNavigate();
	useBodyScrollLock(true);

	useEffect(() => {
		initMercadoPago("TEST-440e66b5-54b5-49f2-9930-3dd2e1baed8e");
	}, []);

	const [month, setMonth] = useState(
		() => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
	);
	const [userEmail, setUserEmail] = useState("test@gmail.com");
	const [rangeStart, setRangeStart] = useState<Date | undefined>();
	const [rangeEnd, setRangeEnd] = useState<Date | undefined>();
	const [step, setStep] = useState<"dates" | "payment" | "verification" | "success">("dates");
	const [paymentOption, setPaymentOption] = useState<"deposit" | "full">(
		isAuthenticated ? "deposit" : "full",
	);
	const [showCardForm, setShowCardForm] = useState(false);
	const [isProcessingPayment, setIsProcessingPayment] = useState(false);
	const [isSendingVerificationCode, setIsSendingVerificationCode] = useState(false);
	const [paymentError, setPaymentError] = useState<string | null>(null);
	const [paymentStatus, setPaymentStatus] = useState<number | null>(null);
	const [guestEmail, setGuestEmail] = useState("");
	const [guestCode, setGuestCode] = useState("");
	const [guestCodeError, setGuestCodeError] = useState<string | null>(null);
	const [guestPaymentData, setGuestPaymentData] = useState<Record<string, unknown> | null>(null);
	const ignoreNextCardPaymentError = useRef(false);
	const [isCreatingReservation, setIsCreatingReservation] = useState(false);
	const [reservationError, setReservationError] = useState<string | null>(null);
	const reservationsQuery = useQuery<boolean>({
		queryKey: ["user-reservations", guestEmail],
		queryFn: async () =>
			(await api.get<boolean>("/api/user/has-reservations", {
				params: { email: guestEmail, searchAccounts: true },
			})).data,
		enabled: !isAuthenticated && step === "verification" && Boolean(guestEmail),
	});

	const clearDateSelection = useCallback(() => {
		setRangeStart(undefined);
		setRangeEnd(undefined);
	}, []);

	async function processPayment(
		formData: Record<string, unknown>,
		code?: string,
	): Promise<void> {
		if (!rangeStart || !rangeEnd || !apartmentId) {
			throw new Error("Faltan datos de la reserva.");
		}
		const { startDate, endDate } = normalizeDateRange(rangeStart, rangeEnd);
		if (rangeHasReservation(startDate, endDate, reservas)) {
			throw new Error("El rango seleccionado incluye fechas que no están disponibles.");
		}

		setIsProcessingPayment(true);
		setPaymentError(null);
		setPaymentStatus(null);

		try {
			const response = await trackedFetch(
				`${apiBaseUrl.replace(/\/$/, "")}/api/Payment/process_card_payment/${apartmentId}`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
					},
					credentials: "include",
					body: JSON.stringify({
						...formData,
						...(code ? { Code: code } : {}),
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

			const responseEmail =
				typeof data?.email === "string" ? data.email : guestEmail;
			if (responseEmail) setUserEmail(responseEmail);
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
		} finally {
			setIsProcessingPayment(false);
		}
	}

	const handlePaymentSubmit = useCallback(async (formData: unknown): Promise<void> => {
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
		if (!isRecord(formData)) {
			const message = "No se pudieron leer los datos del pago.";
			setPaymentError(message);
			throw new Error(message);
		}

		setPaymentError(null);
		setPaymentStatus(null);
		if (!isAuthenticated) {
			const email = getPayerEmail(formData);
			if (!email) {
				const message = "No se encontró el email del pagador. Verificá los datos e intentá nuevamente.";
				setPaymentError(message);
				throw new Error(message);
			}

			setIsSendingVerificationCode(true);
			try {
				await api.post("/api/user/register/send-code", { Email: email });
				setGuestEmail(email);
				setGuestCode("");
				setGuestCodeError(null);
				setGuestPaymentData(formData);
				setStep("verification");
			} catch (error) {
				setPaymentError(
					error instanceof Error ? error.message : "No se pudo enviar el código.",
				);
				throw error;
			} finally {
				setIsSendingVerificationCode(false);
			}
			ignoreNextCardPaymentError.current = true;
			throw new Error("Guest verification is required before payment can continue.");
		}

		try {
			await processPayment(formData);
		} catch (error) {
			setPaymentError(
				error instanceof Error ? error.message : "Error al procesar el pago.",
			);
			throw error;
		}
	}, [
		apartmentId,
		clearDateSelection,
		isAuthenticated,
		paymentOption,
		rangeEnd,
		rangeStart,
		reservas,
	]);

	const handleCardPaymentError = useCallback((error: unknown) => {
		if (ignoreNextCardPaymentError.current) {
			ignoreNextCardPaymentError.current = false;
			return;
		}
		const message =
			isRecord(error) && typeof error.message === "string"
				? error.message
				: "No se pudo inicializar el pago.";
		setPaymentError(message);
	}, []);
	const handleCardPaymentReady = useCallback(() => undefined, []);

	async function submitGuestPayment(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!guestCode.trim()) {
			setGuestCodeError("Ingresá el código que recibiste por email.");
			return;
		}
		if (!guestPaymentData) {
			setPaymentError("No se encontraron los datos del pago. Volvé a intentarlo.");
			return;
		}

		setGuestCodeError(null);
		setPaymentError(null);
		try {
			await processPayment(guestPaymentData, guestCode.trim());
		} catch (error) {
			setPaymentError(
				error instanceof Error ? error.message : "Error al procesar el pago.",
			);
		}
	}

	async function resendVerificationCode() {
		setPaymentError(null);
		setIsSendingVerificationCode(true);
		try {
			await api.post("/api/user/register/send-code", { Email: guestEmail });
			setGuestCode("");
			setGuestCodeError(null);
			toast.success("Código enviado. Revisá tu email.");
		} catch (error) {
			setPaymentError(
				error instanceof Error ? error.message : "No se pudo enviar el código.",
			);
		} finally {
			setIsSendingVerificationCode(false);
		}
	}

	function returnToGuestPayment() {
		ignoreNextCardPaymentError.current = false;
		setGuestCode("");
		setGuestCodeError(null);
		setGuestPaymentData(null);
		setPaymentError(null);
		setStep("payment");
	}

	const selectedDays =
		rangeStart && rangeEnd
			? Math.abs(differenceInCalendarDays(rangeStart, rangeEnd))
			: 0;
	const total = selectedDays * pricePerDay;
	const deposit = total * 0.1;
	const paymentAmount = paymentOption === "deposit" ? deposit : total;
	const cardPaymentInitialization = useMemo(
		() => ({ amount: paymentAmount }),
		[paymentAmount],
	);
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
									: step === "verification"
										? "Verificación"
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
									: step === "verification"
										? "Verificá tu email"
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
				) : step == "payment" || step === "verification" ? (
					<>
					<div className="mt-5" hidden={step !== "payment"}>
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
										initialization={cardPaymentInitialization}
										onReady={handleCardPaymentReady}
										onSubmit={handlePaymentSubmit}
										onError={handleCardPaymentError}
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
					{step === "verification" && (
					<form onSubmit={submitGuestPayment} className="mt-5 space-y-4">
						<p className="text-sm leading-6 text-[#4d5b55]">
							Ingresá el código que enviamos a <strong>{guestEmail}</strong> para continuar con el pago.
						</p>

						{reservationsQuery.isPending && (
							<p role="status" className="text-sm text-[#68716a]">
								Comprobando si hay reservas asociadas a este email...
							</p>
						)}
						{reservationsQuery.data === true && (
							<p role="status" className="rounded-md bg-[#edf2eb] p-3 text-sm leading-6 text-[#385347]">
								Encontramos una cuenta con el email <strong>{guestEmail}</strong>. Esta reserva se vinculará a la cuenta encontrada 	cuando completes el pago.
							</p>
						)}
						{reservationsQuery.isError && (
							<p role="alert" className="text-sm text-[#b74f3d]">
								No se pudo comprobar si hay reservas asociadas a este email.
							</p>
						)}

						<div>
							<label htmlFor="guest-verification-code" className="mb-1.5 block text-sm font-semibold text-[#385347]">
								Código de verificación
							</label>
							<input
								id="guest-verification-code"
								name="code"
								type="text"
								autoComplete="one-time-code"
								value={guestCode}
								onChange={(event) => {
									setGuestCode(event.target.value);
									setGuestCodeError(null);
								}}
								disabled={isProcessingPayment || isSendingVerificationCode}
								aria-invalid={Boolean(guestCodeError)}
								aria-describedby={guestCodeError ? "guest-verification-code-error" : undefined}
								className="w-full rounded-md border border-[#d3d0c6] bg-white px-3 py-2.5 text-[#202722] outline-none transition focus:border-[#e28b68]"
							/>
							{guestCodeError && (
								<p id="guest-verification-code-error" className="mt-1 text-sm text-[#b74f3d]" role="alert">
									{guestCodeError}
								</p>
							)}
						</div>

						{paymentError && (
							<p className="text-sm text-[#b74f3d]" role="alert">{paymentError}</p>
						)}

						<button
							type="submit"
							disabled={isProcessingPayment || isSendingVerificationCode}
							className="ui-button ui-button-md  bg-primary text-primary-foreground  ui-button-block"
						>
							{isProcessingPayment ? "Procesando pago..." : "Confirmar código y pagar"}
						</button>
						<div className="flex flex-wrap gap-2">
							<button
								type="button"
								onClick={returnToGuestPayment}
								disabled={isProcessingPayment || isSendingVerificationCode}
								className="flex-1 cursor-pointer flex w-full items-center justify-center gap-1 py-2 text-sm font-semibold text-[#385347] disabled:opacity-60"
							>
								<ChevronLeft size={16} />
								Volver y editar datos
							</button>
							<button
								type="button"
								onClick={() => void resendVerificationCode()}
								disabled={isProcessingPayment || isSendingVerificationCode}
								className="flex-1 cursor-pointer w-full py-2 text-sm font-semibold text-[#385347] disabled:opacity-60"
							>
								{isSendingVerificationCode ? "Enviando código..." : "Reenviar código"}
							</button>
						</div>
					</form>
					)}
					</>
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
