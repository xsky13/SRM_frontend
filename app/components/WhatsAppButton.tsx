import { useQuery } from "@tanstack/react-query";
import { getWhatsAppNumber } from "~/utils/api";

interface WhatsAppButtonProps {
	apartmentName?: string;
	checkInDate?: string;
	checkOutDate?: string;
}

export default function WhatsAppButton({
	apartmentName,
	checkInDate,
	checkOutDate,
}: WhatsAppButtonProps) {
	const whatsappQuery = useQuery({
		queryKey: ["contact", "whatsapp"],
		queryFn: getWhatsAppNumber,
		meta: { silent: true },
	});

	const message =
		apartmentName && checkInDate && checkOutDate
			? `Hola, me interesa el departamento ${apartmentName}. Quisiera consultar disponibilidad para las fechas ${checkInDate} al ${checkOutDate}.`
			: apartmentName
				? `Hola, me interesa el departamento ${apartmentName}. Quisiera hacer una consulta.`
				: "Hola, me interesa alquilar un departamento. Quisiera hacer una consulta.";

	if (whatsappQuery.isPending || whatsappQuery.isError || !whatsappQuery.data) {
		return null;
	}

	const numeroLimpio = whatsappQuery.data.replace(/\D/g, "");
	const numeroWhatsApp = numeroLimpio.startsWith("54")
		? numeroLimpio
		: `549${numeroLimpio}`;
	const isMobile =
		typeof navigator !== "undefined" &&
		/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
			navigator.userAgent,
		);
	const urlGenerada = isMobile
		? `https://wa.me/${numeroWhatsApp}?text=${encodeURIComponent(message)}`
		: `https://web.whatsapp.com/send?phone=${numeroWhatsApp}&text=${encodeURIComponent(message)}`;

	return (
		<button
			type="button"
			onClick={(event) => {
				event.preventDefault();
				event.stopPropagation();
				window.open(urlGenerada, "_blank", "noopener,noreferrer");
			}}
			className="mt-3 inline-flex items-center justify-center gap-2 rounded-md bg-[#25D366] px-4 py-3 font-semibold text-white transition-colors hover:bg-[#1fb95a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
		>
			<svg
				aria-hidden="true"
				className="h-5 w-5"
				viewBox="0 0 24 24"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				<path
					d="M20.52 3.48A11.86 11.86 0 0 0 12.08 0C5.47 0 .1 5.37.1 11.98c0 2.11.55 4.17 1.6 5.98L0 24l6.2-1.63a11.9 11.9 0 0 0 5.88 1.55h.01c6.61 0 11.98-5.37 11.98-11.98 0-3.2-1.24-6.2-3.55-8.46Z"
					stroke="currentColor"
					strokeWidth="1.7"
					strokeLinejoin="round"
				/>
				<path
					d="M8.17 6.55c-.23-.51-.47-.52-.69-.53h-.59c-.2 0-.53.08-.81.38-.28.31-1.06 1.04-1.06 2.54s1.09 2.95 1.24 3.16c.15.2 2.1 3.36 5.18 4.58 2.56 1.01 3.08.81 3.64.76.56-.05 1.82-.74 2.08-1.45.25-.71.25-1.32.18-1.45-.08-.13-.28-.2-.59-.36-.3-.15-1.82-.9-2.1-1-.28-.1-.48-.15-.69.16-.2.3-.79 1-.96 1.2-.18.2-.36.23-.66.08-.3-.15-1.28-.47-2.44-1.52-.9-.81-1.51-1.81-1.69-2.11-.18-.31-.02-.47.13-.62.14-.14.31-.36.46-.54.15-.18.2-.31.31-.51.1-.2.05-.38-.03-.53l-.9-2.18Z"
					fill="currentColor"
					transform="translate(0 1)"
				/>
			</svg>
			Contactar por WhatsApp
		</button>
	);
}
