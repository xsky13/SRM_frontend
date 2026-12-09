import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import LoadingState from "~/components/LoadingState";
import PaginationControls from "~/components/PaginationControls";
import { getAuditItems } from "~/utils/api";
import { auditPillColor } from "~/types/pills";

export function meta() {
	return [{ title: "Auditoría | Administración | Reservas Moreno" }];
}

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
const AUDIT_ACTIONS = ["Created", "Updated", "Deleted"] as const;
const AUDIT_ENTITY_TYPES = [
	"Apartment",
	"AppUser",
	"Image",
	"Payment",
	"Reservation",
	"VerificationCode",
] as const;

type DatePart = "year" | "month" | "day" | "hour";
type DateFilterPrefix = "after" | "before";
type AuditDateParts = Record<DatePart, string>;

type AuditDateTimeFilterProps = {
	label: string;
	parts: AuditDateParts;
	onChange: (part: DatePart, value: string) => void;
	onClear: () => void;
};

const MONTH_NAMES = Array.from({ length: 12 }, (_, index) =>
	new Intl.DateTimeFormat("es-AR", { month: "long" }).format(new Date(2020, index, 1)),
);

function getDateParts(searchParams: URLSearchParams, prefix: DateFilterPrefix): AuditDateParts {
	return {
		year: searchParams.get(`${prefix}Year`) ?? "",
		month: searchParams.get(`${prefix}Month`) ?? "",
		day: searchParams.get(`${prefix}Day`) ?? "",
		hour: searchParams.get(`${prefix}Hour`) ?? "",
	};
}

function getDateFromParts(parts: AuditDateParts): Date | null {
	if (Object.values(parts).some((value) => !value)) return null;

	const year = Number(parts.year);
	const month = Number(parts.month);
	const day = Number(parts.day);
	const hour = Number(parts.hour);
	if (
		!Number.isInteger(year) ||
		!Number.isInteger(month) ||
		!Number.isInteger(day) ||
		!Number.isInteger(hour) ||
		month < 1 ||
		month > 12 ||
		hour < 0 ||
		hour > 23
	) {
		return null;
	}

	const date = new Date(year, month - 1, day, hour);
	if (
		date.getFullYear() !== year ||
		date.getMonth() !== month - 1 ||
		date.getDate() !== day ||
		date.getHours() !== hour
	) {
		return null;
	}

	return date;
}

function hasDateParts(parts: AuditDateParts) {
	return Object.values(parts).some(Boolean);
}

function AuditDateTimeFilter({
	label,
	parts,
	onChange,
	onClear,
}: AuditDateTimeFilterProps) {
	const currentYear = new Date().getFullYear();
	const selectedYear = Number(parts.year);
	const selectedMonth = Number(parts.month);
	const selectedDay = Number(parts.day);
	const years = Array.from({ length: 22 }, (_, index) => currentYear - 20 + index).reverse();
	if (parts.year && Number.isInteger(selectedYear) && !years.includes(selectedYear)) {
		years.push(selectedYear);
		years.sort((a, b) => a - b);
	}
	const daysInMonth =
		parts.year && parts.month ? new Date(selectedYear, selectedMonth, 0).getDate() : 0;
	const date = getDateFromParts(parts);
	const isActive = hasDateParts(parts);
	const selectClassName =
		"min-w-0 rounded-md border border-[#d8d5ca] bg-[#fffdf9] px-2 py-2 text-sm text-[#202722] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#385347] disabled:cursor-not-allowed disabled:opacity-50";

	return (
		<fieldset className="rounded-md border border-[#e0ded5] p-3">
			<legend className="px-1 text-sm font-semibold text-[#385347]">{label}</legend>
			<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
				<label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-[#68716a]">
					<span>Año</span>
					<select
						value={parts.year}
						onChange={(event) => onChange("year", event.target.value)}
						className={selectClassName}
					>
						<option value="">Seleccionar año</option>
						{years.map((year) => <option key={year} value={year}>{year}</option>)}
					</select>
				</label>
				<label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-[#68716a]">
					<span>Mes</span>
					<select
						value={parts.month}
						disabled={!parts.year}
						onChange={(event) => onChange("month", event.target.value)}
						className={`${selectClassName} capitalize`}
					>
						<option value="">Seleccionar mes</option>
						{MONTH_NAMES.map((month, index) => (
							<option key={month} value={index + 1}>{month}</option>
						))}
					</select>
				</label>
				<label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-[#68716a]">
					<span>Día</span>
					<select
						value={parts.day}
						disabled={!parts.year || !parts.month}
						onChange={(event) => onChange("day", event.target.value)}
						className={selectClassName}
					>
						<option value="">Seleccionar día</option>
						{Array.from({ length: daysInMonth }, (_, index) => index + 1).map((day) => (
							<option key={day} value={day}>{day}</option>
						))}
					</select>
				</label>
				<label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-[#68716a]">
					<span>Hora</span>
					<select
						value={parts.hour}
						disabled={!parts.year || !parts.month || !parts.day}
						onChange={(event) => onChange("hour", event.target.value)}
						className={selectClassName}
					>
						<option value="">Seleccionar hora</option>
						{Array.from({ length: 24 }, (_, hour) => hour).map((hour) => (
							<option key={hour} value={hour}>
								{String(hour).padStart(2, "0")}:00
							</option>
						))}
					</select>
				</label>
			</div>
			<div className="mt-2 flex items-center justify-between gap-2">
				<p className="text-xs text-[#68716a]">
					{date
						? `Filtro activo: ${date.toLocaleString("es-AR", {
								year: "numeric",
								month: "2-digit",
								day: "2-digit",
								hour: "2-digit",
							})}`
						: isActive
							? "Completá año, mes, día y hora para aplicar este filtro."
							: "Sin filtro: se muestran registros de cualquier fecha."}
				</p>
				{isActive && (
					<button
						type="button"
						onClick={onClear}
						className="text-xs font-semibold text-[#385347] underline"
					>
						Quitar filtro
					</button>
				)}
			</div>
		</fieldset>
	);
}

function formatOccurredAt(value: string) {
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value;

	return new Intl.DateTimeFormat("es-AR", {
		dateStyle: "short",
		timeStyle: "medium",
	}).format(date);
}

function getActionLabel(action: string) {
	switch (action) {
		case "Created":
			return "Creado";
		case "Updated":
			return "Actualizado";
		case "Deleted":
			return "Eliminado";
		default:
			return action;
	}
}

function formatChanges(changes: string) {
	try {
		return JSON.stringify(JSON.parse(changes), null, 2);
	} catch {
		return changes;
	}
}

export default function AdminAuditoriaPage() {
	const [searchParams, setSearchParams] = useSearchParams();
	const pageParam = Number(searchParams.get("page"));
	const pageNumber = Number.isSafeInteger(pageParam) && pageParam > 0 ? pageParam : 1;
	const pageSizeParam = Number(searchParams.get("pageSize"));
	const pageSize = PAGE_SIZE_OPTIONS.includes(pageSizeParam) ? pageSizeParam : 25;
	const action = searchParams.get("action") ?? "";
	const entityType = searchParams.get("entityType") ?? "";
	const afterParts = getDateParts(searchParams, "after");
	const beforeParts = getDateParts(searchParams, "before");
	const afterDate = getDateFromParts(afterParts);
	const beforeDate = getDateFromParts(beforeParts);

	const auditQuery = useQuery({
		queryKey: [
			"admin-audit",
			pageNumber,
			pageSize,
			action,
			entityType,
			afterDate?.toISOString() ?? null,
			beforeDate?.toISOString() ?? null,
		],
		queryFn: () => getAuditItems(pageNumber, pageSize, {
			action,
			entityType,
			afterDate: afterDate?.toISOString(),
			beforeDate: beforeDate?.toISOString(),
		}),
		meta: { silent: true },
	});

	useEffect(() => {
		if (!searchParams.has("pageSize") || PAGE_SIZE_OPTIONS.includes(pageSizeParam)) return;

		setSearchParams(
			(current) => {
				const next = new URLSearchParams(current);
				next.delete("pageSize");
				return next;
			},
			{ replace: true },
		);
	}, [pageSizeParam, searchParams, setSearchParams]);

	function updateSearchParameters(updates: Record<string, string | null>) {
		setSearchParams((current) => {
			const next = new URLSearchParams(current);
			for (const [key, value] of Object.entries(updates)) {
				if (value === null) {
					next.delete(key);
				} else {
					next.set(key, value);
				}
			}
			return next;
		});
	}

	function updateDateFilter(prefix: DateFilterPrefix, part: DatePart, value: string) {
		setSearchParams((current) => {
			const next = new URLSearchParams(current);
			const key = `${prefix}${part[0].toUpperCase()}${part.slice(1)}`;
			if (value) {
				next.set(key, value);
			} else {
				next.delete(key);
			}

			const partsToReset: Record<DatePart, DatePart[]> = {
				year: ["month", "day", "hour"],
				month: ["day", "hour"],
				day: ["hour"],
				hour: [],
			};
			for (const resetPart of partsToReset[part]) {
				next.delete(`${prefix}${resetPart[0].toUpperCase()}${resetPart.slice(1)}`);
			}
			next.set("page", "1");
			return next;
		});
	}

	function clearDateFilter(prefix: DateFilterPrefix) {
		setSearchParams((current) => {
			const next = new URLSearchParams(current);
			for (const part of ["year", "month", "day", "hour"] as const) {
				next.delete(`${prefix}${part[0].toUpperCase()}${part.slice(1)}`);
			}
			next.set("page", "1");
			return next;
		});
	}

	const page = auditQuery.data;
	const auditItems = page?.data ?? [];

	return (
		<section>
			<div className="mb-6 flex flex-wrap items-end justify-between gap-4">
				<div>
					<h2 className="font-serif text-4xl tracking-[-0.04em] text-[#385347]">
						Registro de auditoría
					</h2>
					<p className="mt-2 text-sm text-[#68716a]">
						Actividad y cambios registrados en el sistema
					</p>
				</div>
				<label className="flex items-center gap-2 text-sm text-[#68716a]">
					Filas por página
					<select
						value={pageSize}
						onChange={(event) =>
							updateSearchParameters({ page: "1", pageSize: event.target.value })
						}
						className="rounded-md border border-[#d8d5ca] bg-[#fffdf9] px-3 py-2 text-[#202722] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#385347]"
					>
						{PAGE_SIZE_OPTIONS.map((size) => (
							<option key={size} value={size}>{size}</option>
						))}
					</select>
				</label>
			</div>

			<div className="mb-5 grid gap-4 rounded-md border border-[#e0ded5] bg-[#fffdf9] p-4 lg:grid-cols-2">
				<p className="text-sm text-[#68716a] lg:col-span-2">
					Los registros se muestran sin límite de fecha hasta que completes año, mes, día y hora.
				</p>
				<label className="flex flex-col gap-1.5 text-sm font-medium text-[#385347]">
					Acción
					<select
						value={action}
						onChange={(event) =>
							updateSearchParameters({ page: "1", action: event.target.value || null })
						}
						className="rounded-md border border-[#d8d5ca] bg-[#fffdf9] px-3 py-2 text-[#202722] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#385347]"
					>
						<option value="">Todas las acciones</option>
						{AUDIT_ACTIONS.map((value) => (
							<option key={value} value={value}>{getActionLabel(value)}</option>
						))}
					</select>
				</label>
				<label className="flex flex-col gap-1.5 text-sm font-medium text-[#385347]">
					Tipo de entidad
					<select
						value={entityType}
						onChange={(event) =>
							updateSearchParameters({ page: "1", entityType: event.target.value || null })
						}
						className="rounded-md border border-[#d8d5ca] bg-[#fffdf9] px-3 py-2 text-[#202722] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#385347]"
					>
						<option value="">Todas las entidades</option>
						{AUDIT_ENTITY_TYPES.map((value) => (
							<option key={value} value={value}>{value}</option>
						))}
					</select>
				</label>
				<AuditDateTimeFilter
					label="Desde (fecha posterior)"
					parts={afterParts}
					onChange={(part, value) => updateDateFilter("after", part, value)}
					onClear={() => clearDateFilter("after")}
				/>
				<AuditDateTimeFilter
					label="Hasta (fecha anterior)"
					parts={beforeParts}
					onChange={(part, value) => updateDateFilter("before", part, value)}
					onClear={() => clearDateFilter("before")}
				/>
			</div>

			<div className="overflow-x-auto rounded-md border border-[#e0ded5] bg-[#fffdf9]">
				<table className="w-full min-w-[1100px] border-collapse text-left text-sm">
					<thead className="bg-[#edf2e8] text-[#385347]">
						<tr>
							<th scope="col" className="px-5 py-4 font-semibold">Fecha</th>
							<th scope="col" className="px-5 py-4 font-semibold">Usuario</th>
							<th scope="col" className="px-5 py-4 font-semibold">Acción</th>
							<th scope="col" className="px-5 py-4 font-semibold">Entidad</th>
							<th scope="col" className="px-5 py-4 font-semibold">ID de entidad</th>
							<th scope="col" className="px-5 py-4 font-semibold">Cambios</th>
							<th scope="col" className="px-5 py-4 font-semibold">Origen</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-[#ece7df] text-[#202722]">
						{auditQuery.isLoading ? (
							<tr>
								<td colSpan={7} className="px-5 py-8 text-center">
									<LoadingState
										variant="inline"
										label="Cargando auditoría..."
										className="w-full"
									/>
								</td>
							</tr>
						) : auditQuery.isError ? (
							<tr>
								<td colSpan={7} className="px-5 py-8 text-center text-red-700">
									No se pudo cargar la auditoría:{" "}
									{auditQuery.error instanceof Error
										? auditQuery.error.message
										: "Error desconocido"}
								</td>
							</tr>
						) : auditItems.length === 0 ? (
							<tr>
								<td colSpan={7} className="px-5 py-8 text-center text-[#68716a]">
									No hay registros de auditoría
								</td>
							</tr>
						) : (
							auditItems.map((item) => (
								<tr key={item.id}>
									<td className="whitespace-nowrap px-5 py-4">
										{formatOccurredAt(item.occurredAt)}
									</td>
									<td className="max-w-56 break-words px-5 py-4">
										{item.userEmail ?? (item.userId ? item.userId : "Sistema / webhook / invitado")}
									</td>
									<td className="whitespace-nowrap px-5 py-4">
										<span className={auditPillColor(item.action)}>
											{getActionLabel(item.action)}
										</span>
									</td>
									<td className="px-5 py-4 font-medium underline">{item.entityType}</td>
									<td className="max-w-56 break-all px-5 py-4">{item.entityId}</td>
									<td className="max-w-md px-5 py-4">
										{item.changes ? (
											<details>
												<summary className="cursor-pointer font-medium text-[#385347]">
													Ver cambios
												</summary>
												<pre className="mt-2 max-h-80 max-w-md overflow-auto rounded-md bg-black p-3 text-xs leading-5 text-gray-100">
													<code style={{ fontFamily: 'monospace'}}>{formatChanges(item.changes)}</code>
												</pre>
											</details>
										) : (
											"—"
										)}
									</td>
									<td className="max-w-64 break-all px-5 py-4">{item.origin ?? "—"}</td>
								</tr>
							))
						)}
					</tbody>
				</table>
			</div>

			{page && page.totalRecords > 0 && (
				<PaginationControls
					currentPage={pageNumber}
					totalPages={page.totalPages}
					summary={`Página ${page.pageNumber} de ${page.totalPages} · ${page.totalRecords} registros en total`}
					onPageChange={(nextPage) =>
						updateSearchParameters({ page: String(nextPage) })
					}
					isDisabled={auditQuery.isFetching}
					ariaLabel="Paginación de auditoría"
				/>
			)}
		</section>
	);
}
