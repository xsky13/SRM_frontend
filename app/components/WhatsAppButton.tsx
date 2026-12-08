import { useQuery } from "@tanstack/react-query";
import { getWhatsAppNumber } from "~/utils/api";

export default function WhatsAppButton() {
	const phoneNumberQuery = useQuery<string>({
		queryKey: ["whatsapp-number"],
		queryFn: getWhatsAppNumber,
		meta: { silent: true },
	});

	const numeroLimpio = phoneNumberQuery.data?.replace(/\D/g, "");
	if (phoneNumberQuery.isPending || phoneNumberQuery.isError || !numeroLimpio) {
		return null;
	}

	return (
		<a
			href={`https://wa.me/${numeroLimpio}`}
			target="_blank"
			rel="noopener noreferrer"
			aria-label="Contactar por WhatsApp"
			className="ui-button ui-button-md ui-button-block mt-3 gap-2 border-[#25D366] bg-[#25D366] text-white hover:!border-[#20bd5a] hover:!bg-[#20bd5a] hover:!text-white"
		>
			<svg
				aria-hidden="true"
				viewBox="0 0 24 24"
				className="h-5 w-5 shrink-0"
			>
				<path
					fill="#ffffff"
					d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.198-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.875 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.262.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.999-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.002-5.45 4.437-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.895 6.99c-.002 5.45-4.437 9.884-9.888 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 0 5.495 0 12.05c0 2.125.557 4.2 1.617 6.03L0 24l6.09-1.598a12.02 12.02 0 0 0 5.95 1.517h.005c6.554 0 12.05-5.495 12.05-12.05 0-3.22-1.255-6.243-3.536-8.525"
				/>
			</svg>
			<span>Contactar por WhatsApp</span>
		</a>
	);
}
