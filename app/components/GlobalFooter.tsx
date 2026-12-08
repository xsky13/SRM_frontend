import { useQuery } from "@tanstack/react-query";
import { Mail, Phone } from "lucide-react";
import WhatsAppButton from "~/components/WhatsAppButton";
import api from "~/utils/api";

export default function GlobalFooter() {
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
	const adminPhoneLink = adminPhoneQuery.data?.replace(/[^\d+]/g, "");

	return (
		<footer id="contacto" className="bg-[#2f493d] text-[#fffdf8] mt-32">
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
					<div className="sm:col-span-2">
						<WhatsAppButton />
					</div>
				</div>
			</div>
		</footer>
	);
}
