import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import LoadingState from "~/components/LoadingState";
import PaginationControls from "~/components/PaginationControls";
import ChangeAdminUserPasswordModal from "~/components/admin/ChangeAdminUserPasswordModal";
import EditUserModal from "~/components/admin/EditUserModal";
import { UserType, type User, type UserSearchDto } from "~/types/User";
import {
	getAdminUserById,
	getAdminUsers,
	searchAdminUsers,
} from "~/utils/api";
import { ChevronDown, SquareArrowOutUpRight } from "lucide-react";
import { userPillColor } from "~/types/pills";

export function meta() {
	return [{ title: "Usuarios | Administración | Reservas Moreno" }];
}

const PAGE_SIZE_OPTIONS = [5, 10, 15];
type UserSearchType = "id" | "query";

function isUserSearchType(value: string | null): value is UserSearchType {
	return value === "id" || value === "query";
}

function getUserTypeLabel(userType: User["usertype"]) {
	switch (userType) {
		case UserType.Admin:
			return "Administrador";
		case UserType.User:
			return "Usuario";
		case UserType.Guest:
			return "Invitado";
		default:
			return `Desconocido (${userType})`;
	}
}

type UserActionsProps = {
	user: UserSearchDto;
	onEdit: () => void;
	onChangePassword: () => void;
};

function UserActions({ user, onEdit, onChangePassword }: UserActionsProps) {
	return (
		<div className="flex flex-wrap gap-2">
			<button
				type="button"
				onClick={onEdit}
				className="rounded-md bg-[#385347] px-3 py-1.5 font-semibold text-white transition hover:bg-[#2c4238]"
			>
				Editar
			</button>
			<button
				type="button"
				onClick={onChangePassword}
				className="rounded-md border border-[#d8d5ca] px-3 py-1.5 font-semibold text-[#385347] transition hover:bg-[#edf2e8]"
			>
				Cambiar contraseña
			</button>
			<Link
				to={`/admin/usuarios/${encodeURIComponent(user.id)}/detalle`}
				className="inline-flex gap-2 rounded-md border border-[#d8d5ca] px-3 py-1.5 font-semibold text-[#385347] transition hover:bg-[#edf2e8]"
				target="_blank"
			>
				Ver detalles de usuario
				<SquareArrowOutUpRight size={16} />
			</Link>
		</div>
	);
}

export default function AdminUsuariosPage() {
	const [searchParams, setSearchParams] = useSearchParams();
	const pageParam = Number(searchParams.get("page"));
	const pageNumber = Number.isSafeInteger(pageParam) && pageParam > 0 ? pageParam : 1;
	const pageSizeParam = Number(searchParams.get("pageSize"));
	const pageSize = PAGE_SIZE_OPTIONS.includes(pageSizeParam) ? pageSizeParam : 10;
	const searchTypeParam = searchParams.get("searchType");
	const searchType = isUserSearchType(searchTypeParam) ? searchTypeParam : "query";
	const filterTypeParam = searchParams.get("filterType");
	const appliedSearchType = isUserSearchType(filterTypeParam) ? filterTypeParam : null;
	const searchQuery = searchParams.get("query")?.trim() ?? "";
	const filterGuests = searchParams.get("filterGuests") === "true";
	const isSearchActive = Boolean(appliedSearchType && searchQuery);
	const [searchInput, setSearchInput] = useState(searchQuery);
	const [userToEdit, setUserToEdit] = useState<UserSearchDto | null>(null);
	const [userToChangePassword, setUserToChangePassword] = useState<UserSearchDto | null>(null);
	const usersQuery = useQuery({
		queryKey: ["admin-users", pageNumber, pageSize, appliedSearchType, searchQuery, filterGuests],
		queryFn: async () => {
			if (!isSearchActive) return getAdminUsers(pageNumber, pageSize, filterGuests);
			if (appliedSearchType === "id") {
				const user = await getAdminUserById(searchQuery);
				return {
					data: [user],
					pageNumber: 1,
					pageSize: 1,
					totalPages: 1,
					totalRecords: 1,
				};
			}
			return searchAdminUsers(pageNumber, pageSize, searchQuery, filterGuests);
		},
		meta: { silent: true },
	});
	const usersPage = usersQuery.data;
	const users = usersPage?.data ?? [];

	useEffect(() => {
		setSearchInput(searchQuery);
	}, [appliedSearchType, searchQuery]);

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

	function updateSearchParameters(updates: Record<string, string | null>, replace = false) {
		setSearchParams(
			(current) => {
				const next = new URLSearchParams(current);
				for (const [key, value] of Object.entries(updates)) {
					if (value === null) {
						next.delete(key);
					} else {
						next.set(key, value);
					}
				}
				return next;
			},
			{ replace },
		);
	}

	function applySearch(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const query = searchInput.trim();
		if (!query) return;
		updateSearchParameters({
			page: "1",
			filterType: searchType,
			query,
			filterGuests: searchType === "id" || !filterGuests ? null : "true",
		});
	}

	return (
		<section>
			<div className="mb-6 flex flex-wrap items-end justify-between gap-4">
				<div>
					<h2 className="font-serif text-4xl tracking-[-0.04em] text-[#385347]">
						Gestión de Usuarios
					</h2>
					<p className="mt-2 text-sm text-[#68716a]">
						Usuarios registrados en el sistema
					</p>
				</div>
				<label className="flex items-center gap-2 text-sm text-[#68716a]">
					Filas por página
					<select
						value={pageSize}
						onChange={(event) => {
							updateSearchParameters({
								page: "1",
								pageSize: event.target.value,
							});
						}}
						className="rounded-md border border-[#d8d5ca] bg-[#fffdf9] px-3 py-2 text-[#202722] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#385347]"
					>
						{PAGE_SIZE_OPTIONS.map((size) => (
							<option key={size} value={size}>{size}</option>
						))}
					</select>
				</label>
			</div>

			<form
				className="mb-5 flex flex-wrap items-end gap-3"
				onSubmit={applySearch}
			>
				<label className="flex flex-col gap-1.5 text-sm font-medium text-[#385347]">
					Buscar por
					<select
						value={searchType}
						onChange={(event) => {
							const value = event.target.value;
							if (!isUserSearchType(value)) return;
							updateSearchParameters(
								{
									searchType: value,
									filterGuests: value === "id" ? null : filterGuests ? "true" : null,
								},
								true,
							);
						}}
						className="rounded-md border border-[#d8d5ca] bg-[#fffdf9] px-3 py-2 text-[#202722] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#385347]"
					>
						<option value="query">Nombre, apellido o email</option>
						<option value="id">ID de usuario</option>
					</select>
				</label>
				{searchType !== "id" && appliedSearchType !== "id" && (
					<label className="flex items-center gap-2 pb-2 text-sm text-[#4d5b55]">
						<input
							type="checkbox"
							checked={filterGuests}
							onChange={(event) => {
								updateSearchParameters({
									page: "1",
									filterGuests: event.target.checked ? "true" : null,
								});
							}}
							className="size-4 accent-[#385347]"
						/>
						Filtrar usuarios sin cuenta
					</label>
				)}
				<label className="flex min-w-64 flex-1 flex-col gap-1.5 text-sm font-medium text-[#385347]">
					{searchType === "id" ? "ID de usuario" : "Nombre, apellido o email"}
					<input
						type="search"
						value={searchInput}
						onChange={(event) => setSearchInput(event.target.value)}
						placeholder={
							searchType === "id"
								? "Ingresá el ID del usuario"
								: "Ingresá nombre, apellido o email"
						}
						required
						className="rounded-md border border-[#d8d5ca] bg-[#fffdf9] px-3 py-2 text-[#202722] placeholder:text-[#92978f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#385347]"
					/>
				</label>
				<button
					type="submit"
					disabled={usersQuery.isFetching}
					className="rounded-md bg-[#385347] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2c4238] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#385347]"
				>
					Buscar
				</button>
				{isSearchActive && (
					<button
						type="button"
						onClick={() => {
							setSearchInput("");
							updateSearchParameters({
								page: "1",
								filterType: null,
								query: null,
							});
						}}
						className="rounded-md border border-[#d8d5ca] px-4 py-2.5 text-sm font-semibold text-[#385347] transition hover:bg-[#edf2e8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#385347]"
					>
						Limpiar búsqueda
					</button>
				)}
			</form>
			<div className="@container">
				<div className="hidden overflow-x-auto rounded-md border border-[#e0ded5] bg-[#fffdf9] @[920px]:block">
					<table className="w-full min-w-[900px] border-collapse text-left text-sm">
						<thead className="bg-[#edf2e8] text-[#385347]">
							<tr>
								<th scope="col" className="px-5 py-4 font-semibold">Nombre</th>
								<th scope="col" className="px-5 py-4 font-semibold">Apellido</th>
								<th scope="col" className="px-5 py-4 font-semibold">Email</th>
								<th scope="col" className="px-5 py-4 font-semibold">Teléfono</th>
								<th scope="col" className="px-5 py-4 font-semibold">Tipo</th>
								<th scope="col" className="px-5 py-4 font-semibold">Acciones</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-[#ece7df] text-[#202722]">
							{usersQuery.isLoading ? (
								<tr>
									<td colSpan={6} className="px-5 py-8 text-center">
										<LoadingState
											variant="inline"
											label="Cargando usuarios..."
											className="w-full"
										/>
									</td>
								</tr>
							) : usersQuery.isError ? (
								<tr>
									<td colSpan={6} className="px-5 py-8 text-center text-red-700">
										No se pudieron cargar los usuarios:{" "}
										{usersQuery.error instanceof Error
											? usersQuery.error.message
											: "Error desconocido"}
									</td>
								</tr>
							) : users.length === 0 ? (
								<tr>
									<td colSpan={6} className="px-5 py-8 text-center text-[#68716a]">
										{isSearchActive
											? "No se encontraron usuarios para esa búsqueda"
											: "No hay usuarios registrados"}
									</td>
								</tr>
							) : (
								users.map((user) => (
									<tr key={user.id}>
										<td className="px-5 py-4">{user.name}</td>
										<td className="px-5 py-4">{user.lastName}</td>
										<td className="px-5 py-4">{user.email}</td>
										<td className="px-5 py-4">{user.telefono}</td>
										<td className="px-5 py-4">
											<span className={userPillColor(user.usertype)}>{getUserTypeLabel(user.usertype)}</span>
										</td>
										<td className="px-5 py-4">
											<UserActions
												user={user}
												onEdit={() => setUserToEdit(user)}
												onChangePassword={() => setUserToChangePassword(user)}
											/>
										</td>
									</tr>
								))
							)}
						</tbody>
					</table>
				</div>
				<div className="space-y-3 @[920px]:hidden">
					{usersQuery.isLoading ? (
						<div className="rounded-md border border-[#e0ded5] bg-[#fffdf9] px-5 py-8 text-center">
							<LoadingState
								variant="inline"
								label="Cargando usuarios..."
								className="w-full"
							/>
						</div>
					) : usersQuery.isError ? (
						<div className="rounded-md border border-[#e0ded5] bg-[#fffdf9] px-5 py-8 text-center text-red-700">
							No se pudieron cargar los usuarios:{" "}
							{usersQuery.error instanceof Error
								? usersQuery.error.message
								: "Error desconocido"}
						</div>
					) : users.length === 0 ? (
						<div className="rounded-md border border-[#e0ded5] bg-[#fffdf9] px-5 py-8 text-center text-[#68716a]">
							{isSearchActive
								? "No se encontraron usuarios para esa búsqueda"
								: "No hay usuarios registrados"}
						</div>
					) : (
						users.map((user) => (
							<details
								key={user.id}
								className="group rounded-md border border-[#e0ded5] bg-[#fffdf9] p-4 text-sm text-[#202722]"
							>
								<summary className="flex list-none cursor-pointer items-center justify-between gap-3">
									<span className="min-w-0 break-words">
										<span className="block font-semibold text-[#385347]">
											{user.name} {user.lastName}
										</span>
										<span className="mt-1 block break-all text-[#68716a]">
											{user.email}
										</span>
									</span>
									<ChevronDown
										aria-hidden="true"
										className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
									/>
								</summary>
								<dl className="mt-4 space-y-3 border-t border-[#ece7df] pt-3">
									<div>
										<dt className="font-medium text-[#385347]">Teléfono</dt>
										<dd className="mt-0.5 break-words text-[#424a44]">
											{user.telefono || "—"}
										</dd>
									</div>
									<div>
										<dt className="font-medium text-[#385347]">Tipo</dt>
										<dd className="mt-1">
											<span className={userPillColor(user.usertype)}>
												{getUserTypeLabel(user.usertype)}
											</span>
										</dd>
									</div>
								</dl>
								<div className="mt-4 border-t border-[#ece7df] pt-3">
									<UserActions
										user={user}
										onEdit={() => setUserToEdit(user)}
										onChangePassword={() => setUserToChangePassword(user)}
									/>
								</div>
							</details>
						))
					)}
				</div>
			</div>

			{usersPage && usersPage.totalRecords > 0 && (
				<PaginationControls
					currentPage={pageNumber}
					totalPages={usersPage.totalPages}
					summary={`Página ${usersPage.pageNumber} de ${usersPage.totalPages} · ${usersPage.totalRecords} usuarios en total`}
					onPageChange={(page) => updateSearchParameters({ page: String(page) })}
					isDisabled={usersQuery.isFetching}
					ariaLabel="Paginación de usuarios"
				/>
			)}
			<EditUserModal user={userToEdit} onClose={() => setUserToEdit(null)} />
			<ChangeAdminUserPasswordModal
				user={userToChangePassword}
				onClose={() => setUserToChangePassword(null)}
			/>
		</section>
	);
}
