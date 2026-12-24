import type { Receipt } from "@/components/ReceiptPrint";

export interface Seat { id: string; seatNumber: string; zone: string | null; isActive: boolean }
export interface Slot { id: string; name: string; startTime: string; endTime: string; monthlyFee: number; isActive: boolean }
export interface Booking {
    id: string; seatId: string; slotId: string; studentId: string | null; memberName: string; memberPhone: string | null; startDate: string; endDate: string;
    feeAmount: number; paidAt: string | null; status: "ACTIVE" | "CANCELLED" | "REQUESTED" | "DECLINED"; seatNumber: string; slotName: string; startTime: string; endTime: string; receipt: Receipt | null;
}
