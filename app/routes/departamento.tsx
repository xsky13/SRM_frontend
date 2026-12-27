import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { A11y, Navigation } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/navigation";
import type { Departamento } from "~/models/Departamento";
import type { Reserva } from "~/types/Reserva";
import ApartmentLocationMap from "~/components/ApartmentLocationMap";
import CalendarioDisponibilidad from "~/components/CalendarioDisponibilidad";
import LoadingState from "~/components/LoadingState";
import WhatsAppButton from "~/components/WhatsAppButton";
import { useAuthentication } from "~/components/NavegacionUsuario";
import api, {
	AdminReservationDateFilter,
	getAdminReservationsByApartment,
	resolveImageUrl,
} from "~/utils/api";
import type { Route } from "./+types/departamento";
import { MapPin } from "lucide-react";

const RESERVATIONS_PAGE_SIZE = 100;

export function meta() {
	return [{ title: "Departamento | Reservas Moreno" }];
}

export default function DepartamentoDetallePage() {
	const { id } = useParams<Route.ComponentProps["params"]>();
	const location = useLocation();
	const navigate = useNavigate();
	const [selectedImageId, setSelectedImageId] = useState<string>();
	const [showCalendar, setShowCalendar] = useState(false);
	const authQuery = useAuthentication();

	function closeCalendar() {
		setShowCalendar(false);
		navigate(location.pathname, { replace: true, state: null });
	}

	const query = useQuery<Departamento>({
		queryKey: ["apartment", id],
		queryFn: async () => (await api.get(`/api/apartment/${id}`)).data,
		enabled: Boolean(id),
	});

	const reservationsQuery = useQuery<Reserva[]>({
		queryKey: ["reservations", id],
		queryFn: async () => {
			if (!id) {
				throw new Error("No se indicó el departamento para consultar la disponibilidad.");
			}

			const reservations: Reserva[] = [];
			for (let pageNumber = 1; ; pageNumber += 1) {
				const page = await getAdminReservationsByApartment(
					id,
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
		enabled: Boolean(id) && query.data != null && !query.data.isDisabled,
		meta: { errorMessage: "No pudimos cargar la disponibilidad de este departamento" },
	});

	const departamento = query.data;

	if (query.isPending) {
		return <LoadingState label="Cargando departamento..." />; 
	}

	if (!departamento) {
		return <main className="min-h-screen bg-[#f6f4ee] p-8 text-[#202722]">
				<p>No se pudo cargar el departamento.</p>
				<Link className="ui-text-link" to="/">
					Volver a página principal
				</Link>
			</main>
	}

	const formattedPrice = `$${departamento.price.toLocaleString("es-AR")}`;
	const rawLatitude = departamento.latitude;
	const rawLongitude = departamento.longitude;
	const latitude = Number(rawLatitude);
	const longitude = Number(rawLongitude);
	const hasValidCoordinates =
		rawLatitude != null &&
		rawLongitude != null &&
		String(rawLatitude).trim() !== "" &&
		String(rawLongitude).trim() !== "" &&
		Number.isFinite(latitude) &&
		Number.isFinite(longitude) &&
		latitude >= -90 &&
		latitude <= 90 &&
		longitude >= -180 &&
		longitude <= 180;
	const images = departamento.images ?? [];
	const isDisabled = departamento.isDisabled ?? false;
	const galleryImages =
		images.length > 0
			? images
			: [{ id: "cover", url: departamento.coverImgUrl, apartmentId: departamento.id }];
	const selectedImage = galleryImages.find(
		(image) => image.id === selectedImageId,
	);
	const coverImageIndex = galleryImages.findIndex(
		(image) => image.url === departamento.coverImgUrl,
	);
	const selectedImageIndex = selectedImage
		? galleryImages.findIndex((image) => image.id === selectedImage.id)
		: coverImageIndex;

	return (
		<main className="min-h-screen bg-[#f6f4ee] text-[#202722]">
			<section className="mx-auto max-w-7xl px-5 pb-8 md:px-8 mt-14">
				<div className="pb-4">
					<Link
						className="ui-button px-3 py-1.5 text-xs uppercase tracking-[0.12em]"
						to="/"
					>
						Volver al listado
					</Link>
				</div>
				<div className="grid items-start gap-16 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)]">
					<div className="flex flex-col justify-center">
						<h1 className="font-serif text-5xl tracking-tighter text-[#202722] md:text-6xl">
							{departamento.name}
						</h1>

						<p className="mt-4 max-w-md text-base leading-7 text-[#4d5b55]">
							{departamento.description}
						</p>
						<p className="mt-5 mt-4 max-w-md text-base leading-7 text-gray-800 flex items-center gap-2">
							<MapPin size={15} className="" />
							{departamento.location}
						</p>

						<div className="mt-7 rounded-[.8rem] border border-dashed border-[#c8c2b8] bg-[#f5f2ec] p-5">
							<p className="text-xs font-bold uppercase tracking-[0.14em] text-[#e28b68]">Desde</p>
							<div className="mt-3 flex items-end gap-2">
								<span className="font-serif text-5xl tracking-tighter text-[#385347]">
									{formattedPrice}
								</span>
								<span className="pb-2 text-sm text-[#68716a]">la estadía por día</span>
							</div>
						</div>

						<div className="mt-6">
							{isDisabled && (
								<p className="mb-3 rounded-md border border-[#e8d8c8] bg-[#f5f2ec] px-3 py-2 text-sm text-[#68716a]" role="status">
									Este departamento no está disponible para nuevas reservas.
								</p>
							)}
							<button
								type="button"
								onClick={() => setShowCalendar(true)}
								disabled={isDisabled || reservationsQuery.isFetching || reservationsQuery.isError}
								className="ui-button ui-button-md ui-button-block bg-primary text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
							>
								{isDisabled
									? "No disponible"
									: reservationsQuery.isFetching
										? "Cargando disponibilidad..."
										: "Reservar departamento"}
							</button>
							<WhatsAppButton />
							{reservationsQuery.isError && (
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
						</div>
					</div>

					<div className="min-w-0 space-y-3">
						<div className="relative overflow-hidden rounded-sm border border-bcolor shadow-sm bg-[#fffdf9]">
							<div className="relative aspect-[4/3] max-h-[65vh] w-full overflow-hidden">
								<img
									className="block h-full w-full object-cover"
									src={resolveImageUrl(
										selectedImage?.url ?? departamento.coverImgUrl,
									)}
									alt={
										selectedImage
											? `${departamento.name}, vista ${selectedImageIndex + 1}`
											: `${departamento.name}, imagen de portada`
									}
								/>
							</div>
						</div>
						<Swiper
							key={`thumbnails-${departamento.id}`}
							modules={[A11y, Navigation]}
							a11y={{
								prevSlideMessage: "Ver imágenes anteriores",
								nextSlideMessage: "Ver imágenes siguientes",
							}}
							slidesPerView={Math.min(4, galleryImages.length)}
							spaceBetween={8}
							watchSlidesProgress
							navigation={galleryImages.length > 4}
							className="apartment-gallery-thumbnails !h-auto w-full"
						>
							{galleryImages.map((image, index) => (
								<SwiperSlide key={image.id} className="!h-auto">
									<button
										type="button"
										onClick={() => setSelectedImageId(image.id)}
										className={`block aspect-[4/3] w-full max-w-50 overflow-hidden rounded-sm border-2 bg-[#ede9dc] transition ${
											selectedImageIndex === index
												? "border-[#e28b68]"
												: "border-transparent opacity-75 hover:opacity-100"
										}`}
										aria-label={`Mostrar imagen ${index + 1} de ${departamento.name}`}
										aria-pressed={selectedImageIndex === index}
									>
										<img
											className="block h-full w-full object-cover"
											src={resolveImageUrl(image.url)}
											alt=""
										/>
									</button>
								</SwiperSlide>
							))}
						</Swiper>
					</div>
				</div>
			</section>

			<section className="mx-auto max-w-7xl px-5 pb-10 md:px-8">
				<div className="rounded-sm border border-[#d7d1c7] shadow-sm bg-[#fffdf9] p-5 md:p-6">
					<h2 className="mb-4 font-serif text-3xl tracking-[-0.04em] text-[#385347]">Ubicación</h2>

					{!hasValidCoordinates ? (
						<p className="rounded-md bg-[#f5f2ec] px-4 py-6 text-sm text-[#68716a]">
							Ubicación no disponible
						</p>
					) : (
						<ApartmentLocationMap
							latitude={latitude}
							longitude={longitude}
							apartmentName={departamento.name}
							location={departamento.location}
						/>
					)}
				</div>
			</section>

			{showCalendar && !isDisabled && (
				<CalendarioDisponibilidad
					reservas={reservationsQuery.data ?? []}
					pricePerDay={departamento.price}
					apartmentId={departamento.id}
					apartmentName={departamento.name}
					apartmentLocation={departamento.location}
					isAuthenticated={authQuery.data != null}
					onClose={closeCalendar}
				/>
			)}
		</main>
	);
}
