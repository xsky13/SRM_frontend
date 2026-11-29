import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DepartamentoData } from "~/models/Departamento";
import {
	AdminReservationDateFilter,
	createAdminReservation,
	getAdminReservationsByApartment,
	getApartments,
} from "~/utils/api";
import ReservationCalendar, {
	hasReservedDateInRange,
} from "~/components/ReservationCalendar";
import LoadingState from "~/components/LoadingState";
import { ReservationState, type Reserva } from "~/types/Reserva";
import {
	parseDateOnly,
	serializeDateOnly,
	serializeDateOnlyInput,
} from "~/utils/dateOnly";

const RESERVATIONS_PAGE_SIZE = 100;

type CreateReservationModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

type ReservationFormValues = {
  apartmentId: string;
  startDate: string;
  endDate: string;
  userId: string;
  firstName: string;
  lastName: string;
  telefono: string;
  email: string;
};

const initialValues: ReservationFormValues = {
  apartmentId: "",
  startDate: "",
  endDate: "",
  userId: "",
  firstName: "",
  lastName: "",
  telefono: "",
  email: "",
};

function dateKey(date: Date): string {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function isReservationDateReserved(date: Date, reservations: Reserva[]): boolean {
	const currentDate = dateKey(date);
	return reservations.some((reservation) => {
		const checkInDate = dateKey(parseDateOnly(reservation.checkInDate));
		const checkOutDate = dateKey(parseDateOnly(reservation.checkOutDate));
		return (
			currentDate >= checkInDate &&
			currentDate < checkOutDate &&
			(reservation.reservationState === ReservationState.ConfirmedPaymentIncomplete ||
				reservation.reservationState === ReservationState.ConfirmedPaymentComplete ||
				reservation.reservationState === ReservationState.PaymentPending)
		);
	});
}

export default function CreateReservationModal({
  isOpen,
  onClose,
}: CreateReservationModalProps) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState(initialValues);
  const [isRegisteredUser, setIsRegisteredUser] = useState(true);
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const apartmentsQuery = useQuery<DepartamentoData[]>({
    queryKey: ["apartments"],
    queryFn: getApartments,
    enabled: isOpen,
  });
  const reservationsQuery = useQuery<Reserva[]>({
    queryKey: ["reservations", values.apartmentId],
    queryFn: async () => {
      if (!values.apartmentId) {
        throw new Error("Seleccioná un departamento para consultar la disponibilidad.");
      }

      const reservations: Reserva[] = [];
      for (let pageNumber = 1; ; pageNumber += 1) {
        const page = await getAdminReservationsByApartment(
          values.apartmentId,
          pageNumber,
          RESERVATIONS_PAGE_SIZE,
          AdminReservationDateFilter.Future,
        );
        reservations.push(
          ...page.data.map((reservation) => ({
            id: reservation.reservationId,
            apartmentId: reservation.apartmentId,
            checkInDate: reservation.checkInDate,
            checkOutDate: reservation.checkOutDate,
            reservationState: reservation.state,
          })),
        );

        if (pageNumber >= page.totalPages) return reservations;
      }
    },
    enabled: isOpen && Boolean(values.apartmentId),
    meta: { errorMessage: "No pudimos cargar las reservas futuras de este departamento." },
  });
  const selectedRangeUnavailable =
    values.startDate && values.endDate && reservationsQuery.data
      ? hasReservedDateInRange(
          parseDateOnly(values.startDate),
          parseDateOnly(values.endDate),
          (date) => isReservationDateReserved(date, reservationsQuery.data),
        )
      : false;

  const mutation = useMutation({
    mutationFn: createAdminReservation,
    meta: { silent: true },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-reservations"] });
      toast.success("Reserva creada correctamente");
      setValues(initialValues);
      setIsRegisteredUser(true);
      onClose();
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "No se pudo crear la reserva");
    },
  });

  if (!isOpen) return null;

  function updateField(field: keyof ReservationFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function selectApartment(apartmentId: string) {
    setValues((current) => ({
      ...current,
      apartmentId,
      startDate: "",
      endDate: "",
    }));
  }

  function handleCalendarRangeChange(startDate?: Date, endDate?: Date) {
    setValues((current) => ({
      ...current,
      startDate: startDate ? serializeDateOnly(startDate).slice(0, 10) : "",
      endDate: endDate ? serializeDateOnly(endDate).slice(0, 10) : "",
    }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (reservationsQuery.isFetching) {
      toast.error("Esperá a que se verifique la disponibilidad.");
      return;
    }

    if (reservationsQuery.isError || !reservationsQuery.data) {
      toast.error("No se pudo verificar la disponibilidad. Intentá nuevamente.");
      return;
    }

    if (!values.startDate || !values.endDate) {
      toast.error("Seleccioná las fechas de ingreso y salida.");
      return;
    }

    if (values.endDate <= values.startDate) {
      toast.error("La fecha de salida debe ser posterior a la fecha de ingreso.");
      return;
    }

    if (selectedRangeUnavailable) {
      toast.error("El rango seleccionado incluye fechas que no están disponibles.");
      return;
    }

    if (isRegisteredUser && !values.userId.trim()) {
      toast.error("Ingresá el ID del usuario registrado.");
      return;
    }

    if (
      !isRegisteredUser &&
      (!values.firstName.trim() ||
        !values.lastName.trim() ||
        !values.telefono.trim() ||
        !values.email.trim())
    ) {
      toast.error("Completá todos los datos del usuario invitado.");
      return;
    }

    mutation.mutate({
      apartmentId: values.apartmentId,
      startDate: serializeDateOnlyInput(values.startDate),
      endDate: serializeDateOnlyInput(values.endDate),
      isRegisteredUser,
      userId: isRegisteredUser ? values.userId.trim() : null,
      guestUserInfo: isRegisteredUser
        ? null
        : {
            firstName: values.firstName.trim(),
            lastName: values.lastName.trim(),
            telefono: values.telefono.trim(),
            email: values.email.trim(),
          },
    });
  }

  return (
    <div className="fixed inset-0 z-1600 flex items-center justify-center overflow-y-auto bg-black/50 px-4 py-8">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-reservation-title"
        className="my-auto w-full max-w-2xl rounded-xl bg-[#fffdf9] p-6 shadow-xl"
      >
        <h2 id="create-reservation-title" className="text-xl font-semibold text-[#202722]">
          Crear Reserva Manual
        </h2>

        <form onSubmit={submit} className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm font-medium text-[#424a44] sm:col-span-3">
              Departamento
              <select
                required
                value={values.apartmentId}
                onChange={(event) => selectApartment(event.target.value)}
                disabled={apartmentsQuery.isLoading || apartmentsQuery.isError}
                className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
              >
                <option value="">
                  {apartmentsQuery.isLoading ? "Cargando departamentos..." : "Seleccioná un departamento"}
                </option>
                {apartmentsQuery.data?.map((apartment) => (
                  <option key={apartment.id} value={apartment.id}>
                    {apartment.name}
                  </option>
                ))}
              </select>
              {apartmentsQuery.isError && (
                <span className="mt-1 block font-normal text-red-700">
                  No se pudieron cargar los departamentos.
                </span>
              )}
              {apartmentsQuery.data?.length === 0 && (
                <span className="mt-1 block font-normal text-[#68716a]">
                  No hay departamentos disponibles para reservar.
                </span>
              )}
            </label>

            <div className="sm:col-span-3">
              <p className="text-sm font-medium text-[#424a44]">Fechas de reserva</p>
              {!values.apartmentId ? (
                <p className="mt-2 text-sm text-[#68716a]">
                  Seleccioná un departamento para consultar su disponibilidad.
                </p>
              ) : reservationsQuery.isFetching ? (
                <LoadingState
                  variant="inline"
                  label="Cargando reservas futuras..."
                  className="mt-2"
                />
              ) : null}
              {reservationsQuery.isError && !reservationsQuery.isFetching && (
                <p className="mt-2 text-sm text-red-700" role="alert">
                  No se pudo cargar la disponibilidad.{" "}
                  <button
                    type="button"
                    onClick={() => void reservationsQuery.refetch()}
                    className="font-semibold underline"
                  >
                    Reintentar
                  </button>
                </p>
              )}
              <ReservationCalendar
                month={month}
                onMonthChange={setMonth}
                startDate={values.startDate ? parseDateOnly(values.startDate) : undefined}
                endDate={values.endDate ? parseDateOnly(values.endDate) : undefined}
                onRangeChange={handleCalendarRangeChange}
                isDateReserved={(date) =>
                  isReservationDateReserved(date, reservationsQuery.data ?? [])
                }
                disabled={
                  !values.apartmentId ||
                  reservationsQuery.isFetching ||
                  reservationsQuery.isError
                }
                allowFutureMonths
              />
              {selectedRangeUnavailable && (
                <p className="mt-2 text-sm text-red-700" role="alert">
                  El rango seleccionado incluye fechas que no están disponibles.
                </p>
              )}
            </div>
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-[#424a44]">Tipo de usuario</legend>
            <div className="mt-2 flex flex-wrap gap-5">
              <label className="flex items-center gap-2 text-sm text-[#424a44]">
                <input
                  type="radio"
                  name="reservation-user-type"
                  checked={isRegisteredUser}
                  onChange={() => setIsRegisteredUser(true)}
                />
                Usuario Registrado
              </label>
              <label className="flex items-center gap-2 text-sm text-[#424a44]">
                <input
                  type="radio"
                  name="reservation-user-type"
                  checked={!isRegisteredUser}
                  onChange={() => setIsRegisteredUser(false)}
                />
                Usuario Invitado (Guest)
              </label>
            </div>
          </fieldset>

          {isRegisteredUser ? (
            <label className="block text-sm font-medium text-[#424a44]">
              ID del usuario
              <input
                type="text"
                required
                value={values.userId}
                onChange={(event) => updateField("userId", event.target.value)}
                placeholder="Ingresá el ID del usuario"
                className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
              />
            </label>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[#424a44]">
                Nombre
                <input
                  type="text"
                  required
                  value={values.firstName}
                  onChange={(event) => updateField("firstName", event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
                />
              </label>
              <label className="block text-sm font-medium text-[#424a44]">
                Apellido
                <input
                  type="text"
                  required
                  value={values.lastName}
                  onChange={(event) => updateField("lastName", event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
                />
              </label>
              <label className="block text-sm font-medium text-[#424a44]">
                Teléfono
                <input
                  type="tel"
                  required
                  value={values.telefono}
                  onChange={(event) => updateField("telefono", event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
                />
              </label>
              <label className="block text-sm font-medium text-[#424a44]">
                Email
                <input
                  type="email"
                  required
                  value={values.email}
                  onChange={(event) => updateField("email", event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#d8d5cd] bg-white px-3 py-2.5 font-normal"
                />
              </label>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={mutation.isPending}
              className="rounded-lg border border-[#d8d5cd] px-4 py-2 text-sm font-medium text-[#424a44]
                         transition hover:bg-[#f1efe9] focus:outline-none focus-visible:ring-2
                         focus-visible:ring-[#385347]/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                mutation.isPending ||
                !values.apartmentId ||
                apartmentsQuery.isLoading ||
                apartmentsQuery.isError ||
                reservationsQuery.isFetching ||
                reservationsQuery.isError ||
                selectedRangeUnavailable ||
                apartmentsQuery.data?.length === 0
              }
              className="rounded-lg bg-[#385347] px-4 py-2 text-sm font-semibold text-white
                         transition hover:bg-[#2c4238] focus:outline-none focus-visible:ring-2
                         focus-visible:ring-[#385347]/50 focus-visible:ring-offset-2
                         disabled:cursor-not-allowed disabled:opacity-60"
            >
              {mutation.isPending ? "Guardando..." : "Crear reserva"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
