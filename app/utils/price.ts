import { differenceInCalendarDays } from "./dateOnly";

export function calculateRangePrice(checkInDate: Date, checkOutDate: Date, apartmentPrice: number): number {
    const days = differenceInCalendarDays(checkInDate, checkOutDate);
    return apartmentPrice * days;
}