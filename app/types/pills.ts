import { ReservationState } from "./Reserva";
import { UserType } from "./User";

export const statusColors = (state: ReservationState): string => {
    switch (state) {
        case ReservationState.ConfirmedPaymentIncomplete:
        case ReservationState.ConfirmedPaymentComplete:
            return "bg-blue-50 text-blue-800 border border-blue-100";
        case ReservationState.Cancelled:
            return "bg-red-50 text-red-800 border border-red-100"
        default:
            return "bg-[#edf2e8] text-[#385347] border border-[#d7d1c7]";
    }
}

export const userPillColor = (type: UserType): string => {
    const pill = "inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold";
    switch (type) {
        case UserType.Admin:
            return `${pill} bg-red-50 text-red-800 border border-red-100`
        case UserType.User:
            return `${pill} bg-blue-50 text-blue-800 border border-blue-100`
        default:
            return `${pill} bg-[#edf2e8] text-[#385347] border border-[#d7d1c7]`;
    }
}

export const auditPillColor = (action: string): string => {
    const pill = "inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold";
    switch (action) {
        case "Created":
            return `${pill} bg-blue-50 text-blue-800 border border-blue-100`
        case "Updated":
            return `${pill} bg-[#edf2e8] text-[#385347] border border-[#d7d1c7]`;
        case "Deleted":
            return `${pill} bg-red-50 text-red-800 border border-red-100`
        default:
            return `${pill} bg-[#edf2e8] text-[#385347] border border-[#d7d1c7]`;
    }
}