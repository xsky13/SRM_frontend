import { useEffect, useState } from "react";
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
type DateFilterKey = "afterDate" | "beforeDate";

type AuditDateTimeFilterProps = {
	label: string;
	date: Date;
	isActive: boolean;
	onChange: (date: Date) => void;
	onClear: () => void;
};

function AuditDateTimeFilter({
	label,
	date,
	isActive,
	onChange,
	onClear,
}: AuditDateTimeFilterProps) {
	const selectedYear = date.getFullYear();
	const selectedMonth = date.getMonth() + 1;
	const selectedDay = date.getDate();
	const selectedHour = date.getHours();
	const currentYear = new Date().getFullYear();
	const firstYear = Math.min(currentYear - 20, selectedYear);
	const lastYear = Math.max(currentYear + 1, selectedYear);
	const years = Array.from(
		{ length: lastYear - firstYear + 1 },
		(_, index) => firstYear + index,
	);
	const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
	const monthNames = Array.from({ length: 12 }, (_, index) =>
		new Intl.DateTimeFormat("es-AR", { month: "long" }).format(new Date(2020, index, 1)),
	);

	function changePart(part: DatePart, value: number) {
		const year = part === "year" ? value : selectedYear;
		const month = part === "month" ? value : selectedMonth;
		const day = part === "day" ? value : selectedDay;
		const hour = part === "hour" ? value : selectedHour;
		const maxDay = new Date(year, month, 0).getDate();
		onChange(new Date(year, month - 1, Math.min(day, maxDay), hour));
	}

	function select(labelText: string, value: number, options: number[], format: (option: number) => string, part: DatePart) {
		return (
			<label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-[#68716a]">
				<span>{labelText}</span>
				<select
					value={value}
					onChange={(event) => changePart(part, Number(event.target.value))}
					className="min-w-0 rounded-md border border-[#d8d5ca] bg-[#fffdf9] px-2 py-2 text-sm text-[#202722] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#385347]"
				>
					{options.map((option) => (
						<option key={option} value={option}>{format(option)}</option>
					))}
				</select>
			</label>
		);
	}

	return (
		<fieldset className="rounded-md border border-[#e0ded5] p-3">
			<legend className="px-1 text-sm font-semibold text-[#385347]">{label}</legend>
			<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
				{select("Año", selectedYear, years, String, "year")}
				{select("Mes", selectedMonth, Array.from({ length: 12 }, (_, index) => index + 1), (month) => monthNames[month - 1], "month")}
				{select("Día", selectedDay, Array.from({ length: daysInMonth }, (_, index) => index + 1), String, "day")}
				{select("Hora", selectedHour, Array.from({ length: 24 }, (_, index) => index), (hour) => `${String(hour).padStart(2, "0")}:00`, "hour")}
			</div>
			<div className="mt-2 flex items-center justify-between gap-2">
				<p className="text-xs text-[#68716a]">
					{date.toLocaleString("es-AR", {
						year: "numeric",
						month: "2-digit",
						day: "2-digit",
						hour: "2-digit",
					})}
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
	const [defaultDate] = useState(() => new Date());
	const pageParam = Number(searchParams.get("page"));
	const pageNumber = Number.isSafeInteger(pageParam) && pageParam > 0 ? pageParam : 1;
	const pageSizeParam = Number(searchParams.get("pageSize"));
	const pageSize = PAGE_SIZE_OPTIONS.includes(pageSizeParam) ? pageSizeParam : 25;
	const action = searchParams.get("action") ?? "";
	const entityType = searchParams.get("entityType") ?? "";
	const afterDateParam = searchParams.get("afterDate");
	const beforeDateParam = searchParams.get("beforeDate");
	const afterDate = parseDateFilter(afterDateParam) ?? defaultDate;
	const beforeDate = parseDateFilter(beforeDateParam) ?? defaultDate;

	const auditQuery = useQuery({
		queryKey: ["admin-audit", pageNumber, pageSize, action, entityType, afterDateParam, beforeDateParam],
		queryFn: () => getAuditItems(pageNumber, pageSize, {
			action,
			entityType,
			afterDate: afterDateParam ?? undefined,
			beforeDate: beforeDateParam ?? undefined,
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

	function updateDateFilter(key: DateFilterKey, date: Date) {
		updateSearchParameters({ page: "1", [key]: date.toISOString() });
	}

	function parseDateFilter(value: string | null) {
		if (!value) return null;
		const date = new Date(value);
		return Number.isNaN(date.getTime()) ? null : date;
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
					date={afterDate}
					isActive={Boolean(afterDateParam)}
					onChange={(date) => updateDateFilter("afterDate", date)}
					onClear={() => updateSearchParameters({ page: "1", afterDate: null })}
				/>
				<AuditDateTimeFilter
					label="Hasta (fecha anterior)"
					date={beforeDate}
					isActive={Boolean(beforeDateParam)}
					onChange={(date) => updateDateFilter("beforeDate", date)}
					onClear={() => updateSearchParameters({ page: "1", beforeDate: null })}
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
