import { useState } from "react";
import LoadingState from "~/components/LoadingState";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import type { DepartamentoData } from "~/models/Departamento";
import DeleteApartmentModal from "~/components/admin/DeleteApartmentModal";
import { deleteApartment, getApartments, resolveImageUrl } from "~/utils/api";

const excludedColumns = new Set([
  "id",
  "isDeleted",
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

type ApartmentActionsProps = {
  apartment: DepartamentoData;
  onDelete: (apartment: DepartamentoData) => void;
};

function ApartmentActions({ apartment, onDelete }: ApartmentActionsProps) {
  return (
    <div className="flex flex-wrap gap-2">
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
        onClick={() => onDelete(apartment)}
        className="rounded-lg px-4 py-1.5 text-sm font-medium text-red-600 transition
                  hover:bg-red-50 focus:outline-none focus-visible:ring-2
                  focus-visible:ring-red-400/40 active:scale-95"
      >
        Eliminar
      </button>
    </div>
  );
}

export default function ApartmentTable() {
  const queryClient = useQueryClient();
  const [apartmentToDelete, setApartmentToDelete] = useState<DepartamentoData | null>(null);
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
  const apartments = query.data ?? [];
  const columns = [
    ...new Set(apartments.flatMap((apartment) => Object.keys(apartment))),
  ].filter((key) => !excludedColumns.has(key));
  const orderedColumns = columns.includes("coverImgUrl")
    ? ["coverImgUrl", ...columns.filter((key) => key !== "coverImgUrl")]
    : columns;

  return (
    <>
      {query.isLoading ? (
        <div className="rounded-md border border-[#e0ded5] bg-[#fffdf9] px-5 py-8 text-center">
          <LoadingState
            variant="inline"
            label="Cargando departamentos..."
            className="w-full"
          />
        </div>
      ) : query.isError ? (
        <div className="rounded-md border border-[#e0ded5] bg-[#fffdf9] px-5 py-8 text-center text-red-700">
          No se pudieron cargar los departamentos:{" "}
          {query.error instanceof Error ? query.error.message : "Error desconocido"}
        </div>
      ) : apartments.length === 0 ? (
        <div className="rounded-md border border-[#e0ded5] bg-[#fffdf9] px-5 py-8 text-center text-[#68716a]">
          No hay departamentos registrados
        </div>
      ) : (
        <>
          <div className="@container">
            <div className="hidden overflow-x-auto rounded-md border border-[#e0ded5] bg-[#fffdf9] @[800px]:block">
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
                  {apartments.map((apartment, index) => (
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
                          ) : (
                            formatCellValue(apartment[column])
                          )}
                        </td>
                      ))}
                      <td className="px-5 py-4">
                        <ApartmentActions
                          apartment={apartment}
                          onDelete={setApartmentToDelete}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 @[800px]:hidden">
              {apartments.map((apartment, index) => (
                <details
                  key={apartment.id ?? index}
                  className="group rounded-md border border-[#e0ded5] bg-[#fffdf9] p-4 text-sm text-[#202722]"
                >
                  <summary className="flex list-none cursor-pointer items-center justify-between gap-3">
                    <span className="min-w-0 break-words">
                      <span className="block font-semibold text-[#385347]">{apartment.name}</span>
                      <span className="mt-1 block text-[#68716a]">
                        Precio por noche: {formatCellValue(apartment.price)}
                      </span>
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <dl className="mt-4 space-y-3 border-t border-[#ece7df] pt-3">
                    {orderedColumns
                      .filter((column) => column !== "name" && column !== "price")
                      .map((column) => (
                        <div key={column} className="min-w-0">
                          <dt className="font-medium text-[#385347]">{column}</dt>
                          <dd className="mt-0.5 break-words text-[#424a44]">
                            {column === "coverImgUrl" ? (
                              apartment.coverImgUrl ? (
                                <img
                                  src={resolveImageUrl(apartment.coverImgUrl)}
                                  alt={`Imagen de ${apartment.name}`}
                                  className="h-24 w-32 rounded object-cover"
                                />
                              ) : (
                                "Sin imagen"
                              )
                            ) : (
                              formatCellValue(apartment[column]) || "—"
                            )}
                          </dd>
                        </div>
                      ))}
                  </dl>
                  <div className="mt-4 border-t border-[#ece7df] pt-3">
                    <ApartmentActions
                      apartment={apartment}
                      onDelete={setApartmentToDelete}
                    />
                  </div>
                </details>
              ))}
            </div>
          </div>
        </>
      )}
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
