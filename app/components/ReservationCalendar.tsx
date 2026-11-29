import { useState } from "react";
import { ChevronLeft, ChevronRight, CircleCheck, CircleX } from "lucide-react";
import { differenceInCalendarDays } from "~/utils/dateOnly";

type ReservationCalendarProps = {
	month: Date;
	onMonthChange: (month: Date) => void;
	startDate?: Date;
	endDate?: Date;
	onRangeChange: (startDate?: Date, endDate?: Date) => void;
	onResetSelection?: () => void;
	isDateReserved: (date: Date) => boolean;
	onRangeConflict?: () => void;
	pricePerNight?: number;
	disabled?: boolean;
	resetDisabled?: boolean;
	resetLabel?: string;
	allowFutureMonths?: boolean;
	className?: string;
};

const monthFormatter = new Intl.DateTimeFormat("es-AR", {
	month: "long",
	year: "numeric",
});
const weekdayFormatter = new Intl.DateTimeFormat("es-AR", { weekday: "short" });

function dateKey(date: Date): string {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatReadableDate(date: Date): string {
	return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}

function isSelectableDate(date: Date): boolean {
	const today = new Date();
	const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	const normalizedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
	return normalizedDate.getTime() >= todayStart.getTime();
}

function isBetween(date: Date, start?: Date, end?: Date): boolean {
	if (!start || !end) return false;
	return (
		date.getTime() >= Math.min(start.getTime(), end.getTime()) &&
		date.getTime() <= Math.max(start.getTime(), end.getTime())
	);
}

export function normalizeDateRange(start: Date, end: Date) {
	return start.getTime() <= end.getTime()
		? { startDate: start, endDate: end }
		: { startDate: end, endDate: start };
}

export function hasReservedDateInRange(
	start: Date,
	end: Date,
	isDateReserved: (date: Date) => boolean,
): boolean {
	const { startDate, endDate } = normalizeDateRange(start, end);
	for (
		const date = new Date(startDate);
		date < endDate;
		date.setDate(date.getDate() + 1)
	) {
		if (isDateReserved(date)) return true;
	}
	return false;
}

function formatPrice(value: number): string {
	return `$${value.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
}

export default function ReservationCalendar({
	month,
	onMonthChange,
	startDate,
	endDate,
	onRangeChange,
	onResetSelection,
	isDateReserved,
	onRangeConflict,
	pricePerNight,
	disabled = false,
	resetDisabled = false,
	resetLabel = "Limpiar selección",
	allowFutureMonths = false,
	className,
}: ReservationCalendarProps) {
	const [selectionError, setSelectionError] = useState<string | null>(null);
	const today = new Date();
	const firstAllowedMonth = new Date(today.getFullYear(), today.getMonth(), 1);
	const lastAllowedMonth = allowFutureMonths
		? undefined
		: new Date(today.getFullYear(), today.getMonth() + 1, 1);
	const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
	const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
	const offset = (firstDay.getDay() + 6) % 7;
	const weekdays = Array.from({ length: 7 }, (_, index) => {
		const date = new Date(2024, 0, index + 1);
		return weekdayFormatter.format(date).replace(".", "").slice(0, 2);
	});
	const days = Array.from({ length: offset + daysInMonth }, (_, index) =>
		index < offset
			? null
			: new Date(month.getFullYear(), month.getMonth(), index - offset + 1),
	);

	function handleDayClick(date: Date) {
		if (disabled || !isSelectableDate(date)) return;

		const reserved = isDateReserved(date);
		const canSelectAsCheckout = Boolean(
			startDate && !endDate && dateKey(date) > dateKey(startDate),
		);
		if (reserved && !canSelectAsCheckout) return;

		setSelectionError(null);
		if (!startDate || endDate) {
			onRangeChange(date, undefined);
			return;
		}

		const { startDate: normalizedStart, endDate: normalizedEnd } =
			normalizeDateRange(startDate, date);
		if (normalizedStart.getTime() === normalizedEnd.getTime()) {
			setSelectionError("La fecha de salida debe ser posterior a la fecha de ingreso.");
			return;
		}
		if (hasReservedDateInRange(normalizedStart, normalizedEnd, isDateReserved)) {
			setSelectionError("El rango seleccionado incluye fechas que no están disponibles.");
			onRangeConflict?.();
			return;
		}

		onRangeChange(normalizedStart, normalizedEnd);
	}

	const selectedNights =
		startDate && endDate
			? Math.abs(differenceInCalendarDays(startDate, endDate))
			: 0;

	return (
		<div className={className}>
			<div className="mt-3 flex items-center justify-between gap-2">
				<button
					type="button"
					disabled={disabled || month.getTime() <= firstAllowedMonth.getTime()}
					onClick={() =>
						onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))
					}
					className="ui-icon-button p-1.5 disabled:cursor-not-allowed disabled:opacity-40"
					aria-label="Mes anterior"
				>
					<ChevronLeft size={16} />
				</button>
				<strong className="min-w-32 text-center text-sm capitalize text-[#385347]">
					{monthFormatter.format(month)}
				</strong>
				<button
					type="button"
					disabled={
						disabled ||
						(lastAllowedMonth !== undefined &&
							month.getTime() >= lastAllowedMonth.getTime())
					}
					onClick={() =>
						onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))
					}
					className="ui-icon-button p-1.5 disabled:cursor-not-allowed disabled:opacity-40"
					aria-label="Mes siguiente"
				>
					<ChevronRight size={16} />
				</button>
			</div>

			<div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] text-[#68716a]">
				{weekdays.map((day) => (
					<div key={day} className="py-1 font-bold uppercase">{day}</div>
				))}
				{days.map((date, index) =>
					date ? (() => {
						const reserved = isDateReserved(date);
						const canSelectAsCheckout = Boolean(
							startDate &&
							!endDate &&
							dateKey(date) > dateKey(startDate),
						);
						const selected =
							isBetween(date, startDate, endDate) ||
							Boolean(startDate && dateKey(date) === dateKey(startDate));
						const selectable = isSelectableDate(date);
						return (
							<button
								key={dateKey(date)}
								type="button"
								title={
									reserved && selected
										? "Fecha reservada y seleccionada en este rango"
										: reserved && canSelectAsCheckout
										? "Disponible como fecha de salida"
										: reserved
											? "Fecha reservada"
											: ""
								}
								disabled={
									disabled ||
									!selectable ||
									(reserved && !canSelectAsCheckout)
								}
								onClick={() => handleDayClick(date)}
								className={`aspect-square rounded-sm border border-transparent p-0.5 text-xs font-semibold transition ${
									reserved
										? `${selected ? "border-[#385347] ring-2 ring-[#385347]/70" : ""} ${canSelectAsCheckout && selectable && !disabled ? "cursor-pointer" : "cursor-not-allowed"} bg-[#f3ddd3] text-[#a85c43]`
										: !selectable || disabled
											? "cursor-not-allowed bg-[#f0efe9] text-[#a6a29a]"
											: selected
												? "bg-[#385347] text-white shadow-sm"
												: "bg-[#edf2e8] text-[#385347] hover:bg-[#dce8d8]"
								}`}
								aria-label={`${date.getDate()} de ${monthFormatter.format(month)}${
									canSelectAsCheckout && reserved
										? ", reservada pero disponible como fecha de salida"
										: reserved
											? ", reservado"
											: ", disponible"
								}${selected ? ", dentro del rango seleccionado" : ""}`}
							>
								{date.getDate()}
							</button>
						);
					})() : <div key={`empty-${index}`} />,
				)}
			</div>

			<p className="mt-3 text-center text-sm text-muted-foreground" aria-live="polite">
				{!startDate
					? "Hacé clic en la fecha de ingreso y luego en la fecha de salida."
					: !endDate
						? "Fecha de entrada seleccionada. Ahora elegí la fecha de salida."
						: "Hacé clic en otra fecha para iniciar una nueva selección."}
			</p>

			<div className="mt-4 flex flex-wrap gap-4 border-t border-[#ece7df] pt-3 text-xs text-[#4d5b55]">
				{/* <span className="inline-flex items-center gap-1.5">
					<CircleCheck size={14} className="text-[#6b8b63]" /> Disponible
				</span>
				<span className="inline-flex items-center gap-1.5">
					<CircleX size={14} className="text-[#c7765a]" /> Reservado
				</span> */}
				{startDate && endDate && (
					<>
						<span className="w-full text-sm text-[#385347]">
							Del <span className="font-medium">{formatReadableDate(startDate)}</span> al{" "}
							<span className="font-medium">{formatReadableDate(endDate)}</span>
							{" "}· {selectedNights} {selectedNights === 1 ? "noche" : "noches"}
							{pricePerNight !== undefined && (
								<> · {formatPrice(selectedNights * pricePerNight)}</>
							)}
						</span>
						<span className="w-full text-[#68716a]">
							La última fecha seleccionada es el día de salida.
						</span>
					</>
				)}
			</div>

			{selectionError && (
				<p className="mt-3 text-sm text-[#b74f3d]" role="alert">
					{selectionError}
				</p>
			)}
			{(startDate || endDate) && (
				<div className="mt-3 flex justify-end">
					<button
						type="button"
						disabled={resetDisabled}
						onClick={() => {
							setSelectionError(null);
							if (onResetSelection) {
								onResetSelection();
							} else {
								onRangeChange(undefined, undefined);
							}
						}}
						className="text-sm font-semibold text-[#385347] underline underline-offset-2 hover:text-[#2c4238] disabled:cursor-not-allowed disabled:opacity-50"
						aria-label={resetLabel}
						title={resetDisabled ? "Cambiá las fechas antes de restablecer la selección" : undefined}
					>
						{resetLabel}
					</button>
				</div>
			)}
		</div>
	);
}
