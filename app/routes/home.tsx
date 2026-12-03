import type { Route } from "./+types/home";
import TarjetaDepartamento from "~/components/DepartamentoCard";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import api, { resolveImageUrl } from "~/utils/api";
import type { Departamento } from "~/models/Departamento";
import LoadingState from "~/components/LoadingState";
import { ArrowLeft, ArrowRight, Mail, MapPin, Phone } from "lucide-react";

export function meta({}: Route.MetaArgs) {
	return [
		{ title: "Reservas Moreno" },
		{ name: "description", content: "Reserve departamentos para su estadia en Libertador San Martin." },
	];
}

export default function Home() {
	const [featuredIndex, setFeaturedIndex] = useState(0);
	const [isSliding, setIsSliding] = useState(false);
	const isSlidingRef = useRef(false);
	const slidingTimeoutRef = useRef<number | null>(null);
	const query = useQuery<Departamento[]>({
		queryKey: ["apartments"],
		queryFn: async () =>
			await api.get("/api/apartment").then((res) => res.data),
	});
	const adminEmailQuery = useQuery<string>({
		queryKey: ["admin-email"],
		queryFn: async () =>
			await api.get<string>("/api/user/admin_email").then((res) => res.data),
	});
	const adminPhoneQuery = useQuery<string>({
		queryKey: ["admin-telefono"],
		queryFn: async () =>
			await api.get<string>("/api/user/admin_telefono").then((res) => res.data),
	});

	const apartments = query.data ?? [];
	const adminPhoneLink = adminPhoneQuery.data?.replace(/[^\d+]/g, "");
	const activeFeaturedIndex = apartments.length
		? featuredIndex % apartments.length
		: 0;
	const featured = apartments[activeFeaturedIndex];
	const isSingleApartment = apartments.length === 1;
	const isListing = apartments.length > 1;

	const navigateFeatured = (direction: -1 | 1) => {
		if (isSlidingRef.current) return;

		isSlidingRef.current = true;
		setIsSliding(true);
		setFeaturedIndex((current) =>
			(current + direction + apartments.length) % apartments.length
		);
		slidingTimeoutRef.current = window.setTimeout(() => {
			isSlidingRef.current = false;
			setIsSliding(false);
		}, 700);
	};

	useEffect(() => {
		return () => {
			if (slidingTimeoutRef.current !== null) {
				window.clearTimeout(slidingTimeoutRef.current);
			}
		};
	}, []);

	useEffect(() => {
		if (apartments.length < 2) return;

		const interval = window.setInterval(() => {
			setFeaturedIndex((current) => (current + 1) % apartments.length);
		}, 7000);

		return () => window.clearInterval(interval);
	}, [apartments.length]);

	if (query.isPending) return <LoadingState label="Cargando departamentos..." />;

	return (
		<main className="min-h-screen bg-[#f7f5ef] font-sans text-[#202722]">
			<section className="border-b border-[#dddacf]">
				<div className="mx-auto grid min-h-[620px] max-w-[1440px] md:grid-cols-[46%_54%]">
					<div className="flex flex-col justify-between px-5 py-12 md:px-10 md:py-16 lg:px-16 lg:py-20">
						<div className="max-w-[620px]">
							{
								isSingleApartment &&
								<div className="mb-8 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[#657069]">
									<span className="h-px w-8 bg-[#e28b68]" />
									{featured?.location ?? "Libertador San Martin"}
								</div>
							}
							<h1 className="max-w-[560px] font-serif text-[clamp(48px,6vw,82px)] font-normal leading-[0.94] tracking-[-0.055em] text-[#2f493d]">
								{isSingleApartment
									? <>{featured.name}. <em className="text-[#de8061]">Tu lugar en Libertador San Martín.</em></>
									: <>Reserva un departamento para tu estadía.</>}
							</h1>
							<p className="mt-7 max-w-md text-base leading-7 text-[#68716a] md:text-lg">
								{isSingleApartment
									? featured.description
									: "Monoambientes equipados para estadías cortas."}
							</p>
						</div>

						<div className="mt-12 flex flex-col gap-3 sm:flex-row">
							{isSingleApartment && featured ? (
								<a
									href={`/departamento/${featured.id}`}
									className="inline-flex min-h-12 items-center justify-center gap-3 rounded-sm bg-[#2f493d] px-6 text-sm font-bold text-white transition hover:bg-[#24382f]"
								>
									Ver disponibilidad
									<ArrowRight size={17} />
								</a>
							) : (
								<a
									href="#departamentos"
									className="inline-flex min-h-12 items-center justify-center gap-3 rounded-sm bg-[#2f493d] px-6 text-sm font-bold text-white transition hover:bg-[#24382f]"
								>
									Ver departamentos
									<ArrowRight size={17} />
								</a>
							)}
						</div>
					</div>

					<div className="relative min-h-[420px] max-h-[90vh] overflow-hidden bg-[#dde2d4] md:min-h-0">
						<div className="absolute inset-0 bg-[linear-gradient(135deg,#d9dfcf,#cbd5c2_55%,#edc4aa)]" />
						{apartments.map((apartment, index) => (
							apartment.coverImgUrl && (
								<img
									key={apartment.id}
									src={resolveImageUrl(apartment.coverImgUrl)}
									alt={`Interior de ${apartment.name}`}
									aria-hidden={index !== activeFeaturedIndex}
									className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-in-out ${
										index === activeFeaturedIndex ? "opacity-100" : "opacity-0"
									}`}
								/>
							)
						))}
						<div className="absolute inset-0 bg-gradient-to-t from-[#1d2c25]/35 via-transparent to-transparent" />
						{isListing && (
							<div className="absolute right-5 top-5 z-20 flex gap-2 md:right-8 md:top-8">
								<button
									type="button"
									aria-label="Departamento destacado anterior"
									onClick={() => navigateFeatured(-1)}
									disabled={isSliding}
									className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#fffdf8]/95 text-[#2f493d] shadow-sm transition hover:bg-white"
								>
									<ArrowLeft size={18} />
								</button>
								<button
									type="button"
									aria-label="Siguiente departamento destacado"
									onClick={() => navigateFeatured(1)}
									disabled={isSliding}
									className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#fffdf8]/95 text-[#2f493d] shadow-sm transition hover:bg-white"
								>
									<ArrowRight size={18} />
								</button>
							</div>
						)}
						{apartments.map((apartment, index) => (
							<a
								key={apartment.id}
								href={`/departamento/${apartment.id}`}
								aria-hidden={index !== activeFeaturedIndex}
								tabIndex={index === activeFeaturedIndex ? 0 : -1}
								className={`absolute bottom-5 left-5 right-5 z-10 flex items-end justify-between gap-4 rounded-sm bg-[#fffdf8]/95 p-5 text-[#2f493d] backdrop-blur-sm transition-opacity duration-500 ease-in-out md:bottom-8 md:left-8 md:right-8 ${
									index === activeFeaturedIndex
										? "opacity-100"
										: "pointer-events-none opacity-0"
								}`}
							>
								<div>
									{/* <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7d837d]">Destacado</p> */}
									<p className="font-serif text-2xl">{apartment.name}</p>
									<p className="mt-1 flex items-center gap-1 text-xs text-[#68716a]">
										<MapPin size={13} /> {apartment.location}
									</p>
								</div>
								<ArrowRight className="mb-1 shrink-0" size={20} />
							</a>
						))}
					</div>
				</div>
			</section>

			{isListing && (
				<section className="mx-auto max-w-[1440px] px-5 py-16 md:px-10 md:py-24 lg:px-16" id="departamentos">
					<div className="mb-9 flex flex-col justify-between gap-4 border-b border-[#dddacf] pb-7 md:flex-row md:items-end">
						<div>
							<p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[#de8061]">Coleccion Moreno</p>
							<h2 className="font-serif text-[38px] font-normal leading-tight tracking-[-0.04em] text-[#2f493d] md:text-[48px]">
								Elegi tu departamento
							</h2>
						</div>
						<p className="text-sm text-[#68716a]">
							{apartments.length} departamentos disponibles
						</p>
					</div>
					<div className="grid grid-cols-1 gap-x-5 gap-y-9 md:grid-cols-2 lg:grid-cols-3">
						{apartments.map((apartment) => (
							<TarjetaDepartamento departamento={apartment} key={apartment.id} />
						))}
					</div>
				</section>
			)}

			<section id="contacto" className="bg-[#2f493d] text-[#fffdf8]">
				<div className="mx-auto grid max-w-[1440px] gap-10 px-5 py-14 md:grid-cols-[1fr_auto] md:items-center md:px-10 lg:px-16">
					<div>
						<p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[#b8c5b8]">Reservas directas</p>
						<h2 className="font-serif text-[34px] font-normal tracking-[-0.035em] md:text-[42px]">
							Necesitas ayuda para reservar?
						</h2>
					</div>
					<div className="grid gap-3 sm:grid-cols-2">
						{adminEmailQuery.data ? (
							<a href={`mailto:${adminEmailQuery.data}`} className="flex min-w-[220px] items-center gap-3 border border-[#718177] px-5 py-4 text-sm transition hover:border-[#b8c5b8]">
								<Mail size={18} />
								{adminEmailQuery.data}
							</a>
						) : (
							<p className="flex min-w-[220px] items-center gap-3 border border-[#718177] px-5 py-4 text-sm">
								<Mail size={18} />
								{adminEmailQuery.isError
									? "No se pudo cargar el email."
									: "Cargando email..."}
							</p>
						)}
						{adminPhoneQuery.data && adminPhoneLink ? (
							<a href={`tel:${adminPhoneLink}`} className="flex min-w-[220px] items-center gap-3 border border-[#718177] px-5 py-4 text-sm transition hover:border-[#b8c5b8]">
								<Phone size={18} />
								{adminPhoneQuery.data}
							</a>
						) : (
							<p className="flex min-w-[220px] items-center gap-3 border border-[#718177] px-5 py-4 text-sm">
								<Phone size={18} />
								{adminPhoneQuery.isError
									? "No se pudo cargar el teléfono."
									: "Cargando teléfono..."}
							</p>
						)}
					</div>
				</div>
			</section>
		</main>
	);
}
