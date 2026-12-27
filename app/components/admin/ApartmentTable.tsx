import { useState } from "react";
import LoadingState from "~/components/LoadingState";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { toast } from "sonner";
import type { DepartamentoData } from "~/models/Departamento";
import DisableApartmentModal from "~/components/admin/DisableApartmentModal";
import DeleteApartmentModal from "~/components/admin/DeleteApartmentModal";
import { deleteApartment, getApartments, resolveImageUrl, toggleApartmentDisabled } from "~/utils/api";

const excludedColumns = new Set([
  "id",
  "isDeleted",
  "isDisabled",
  "images",
  "latitude",
  "longitude",
]);

function formatCellValue(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

export default function ApartmentTable() {
  const queryClient = useQueryClient();
  const [apartmentToDelete, setApartmentToDelete] = useState<DepartamentoData | null>(null);
  const [apartmentToDisable, setApartmentToDisable] = useState<DepartamentoData | null>(null);
  const query = useQuery<DepartamentoData[]>({
    queryKey: ["apartments"],
    queryFn: getApartments,
  });
  const deleteMutation = useMutation({
    mutationFn: deleteApartment,
    meta: { silent: true },
    onSuccess: async () => {
      setApartmentToDelete(null);
      await queryClient.invalidateQueries({ queryKey: ["apartments"] });
      toast.success("Departamento eliminado correctamente");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar el departamento");
    },
  });
  const toggleDisabledMutation = useMutation({
    mutationFn: ({ id }: { id: string; isDisabled: boolean }) => toggleApartmentDisabled(id),
    meta: { silent: true },
    onSuccess: async (_data, { id, isDisabled }) => {
      if (isDisabled) setApartmentToDisable(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["apartments"] }),
        queryClient.invalidateQueries({ queryKey: ["apartment", id] }),
      ]);
      toast.success(
        isDisabled
          ? "Departamento deshabilitado correctamente"
          : "Departamento habilitado correctamente",
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "No se pudo cambiar la disponibilidad");
    },
  });
  const apartments = query.data ?? [];
  const columns = [
    ...new Set(apartments.flatMap((apartment) => Object.keys(apartment))),
  ].filter((key) => !excludedColumns.has(key));
  const orderedColumns = columns.includes("coverImgUrl")
    ? ["coverImgUrl", ...columns.filter((key) => key !== "coverImgUrl")]
    : columns;

  return (
    <>
      <div className="overflow-x-auto rounded-md border border-[#e0ded5] bg-[#fffdf9]">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead className="bg-[#edf2e8] text-[#385347]">
            <tr>
              {/* {orderedColumns.map((column) => (
                <th key={column} scope="col" className="px-5 py-4 font-semibold">
                  {column}
                </th>
              ))} */}
              <th className="px-5 py-4 font-semibold">
                Imágen principal
              </th>
              <th className="px-5 py-4 font-semibold">
                Nombre
              </th>
              <th className="px-5 py-4 font-semibold">
                Dirección
              </th>
              <th className="px-5 py-4 font-semibold">
                Precio por noche
              </th>
              <th scope="col" className="px-5 py-4 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ece7df] text-[#202722]">
            {query.isLoading ? (
              <tr>
                <td colSpan={orderedColumns.length + 1} className="px-5 py-8 text-center">
                  <LoadingState
                    variant="inline"
                    label="Cargando departamentos..."
                    className="w-full"
                  />
                </td>
              </tr>
            ) : query.isError ? (
              <tr>
                <td colSpan={orderedColumns.length + 1} className="px-5 py-8 text-center text-red-700">
                  No se pudieron cargar los departamentos:{" "}
                  {query.error instanceof Error ? query.error.message : "Error desconocido"}
                </td>
              </tr>
            ) : apartments.length === 0 ? (
              <tr>
                <td colSpan={orderedColumns.length + 1} className="px-5 py-8 text-center text-[#68716a]">
                  No hay departamentos registrados
                </td>
              </tr>
            ) : (
              apartments.map((apartment, index) => (
                <tr key={apartment.id ?? index}>
                  {orderedColumns.map((column) => (
                    <td
                      key={column}
                      className={`px-5 py-4 ${column === "description" ? "max-w-xs truncate" : ""}`}
                      title={column === "description" ? formatCellValue(apartment[column]) : undefined}
                    >
                      {column === "coverImgUrl" ? (
                        apartment.coverImgUrl ? (
                          <img
                            src={resolveImageUrl(apartment.coverImgUrl)}
                            alt={`Imagen de ${apartment.name}`}
                            className="h-12 w-16 rounded object-cover"
                          />
                        ) : null
                      ) : column === "name" ? (
                        <div>
                          <span>{formatCellValue(apartment[column])}</span>
                          {apartment.isDisabled && (
                            <span className="mt-1 block text-xs font-semibold text-[#a84032]">
                              Deshabilitado
                            </span>
                          )}
                        </div>
                      ) : (
                        formatCellValue(apartment[column])
                      )}
                    </td>
                  ))}
                  <td className="px-5 py-4">
                    <div className="flex flex-col items-start gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (apartment.isDisabled) {
                            toggleDisabledMutation.mutate({ id: apartment.id, isDisabled: false });
                          } else {
                            setApartmentToDisable(apartment);
                          }
                        }}
                        disabled={toggleDisabledMutation.isPending}
                        className="rounded-lg border border-[#385347] px-3 py-1.5 text-sm font-semibold text-[#385347] transition hover:bg-[#edf2e8] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {apartment.isDisabled ? "Habilitar" : "Deshabilitar"}
                      </button>
                      <Link
                        to={`/admin/departamentos/${apartment.id}/editar`}
                        className="rounded-lg bg-[#385347] px-4 py-1.5 text-sm font-semibold text-white shadow-sm
                                  transition hover:bg-[#2c4238] focus:outline-none focus-visible:ring-2
                                  focus-visible:ring-[#385347]/50 focus-visible:ring-offset-2 active:scale-95"
                      >
                        Editar
                      </Link>

                      <button
                        type="button"
                        onClick={() => setApartmentToDelete(apartment)}
                        className="rounded-lg px-4 py-1.5 text-sm font-medium text-red-600 transition
                                  hover:bg-red-50 focus:outline-none focus-visible:ring-2
                                  focus-visible:ring-red-400/40 active:scale-95"
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <DisableApartmentModal
        apartment={apartmentToDisable}
        isPending={toggleDisabledMutation.isPending}
        onClose={() => setApartmentToDisable(null)}
        onConfirm={() => {
          if (apartmentToDisable) {
            toggleDisabledMutation.mutate({
              id: apartmentToDisable.id,
              isDisabled: true,
            });
          }
        }}
      />
      <DeleteApartmentModal
        isOpen={apartmentToDelete !== null}
        onClose={() => setApartmentToDelete(null)}
        onConfirm={() => {
          if (apartmentToDelete) deleteMutation.mutate(apartmentToDelete.id);
        }}
        apartmentId={apartmentToDelete?.id ?? null}
        apartmentName={apartmentToDelete?.name ?? ""}
        isPending={deleteMutation.isPending}
      />
    </>
  );
}
