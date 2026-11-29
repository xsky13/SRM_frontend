import { ReservationState } from "./Reserva";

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