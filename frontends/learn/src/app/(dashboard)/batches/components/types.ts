export interface StudentRequest {
  id: string;
  studentId: string;
  status: "pending" | "assigned" | "no_match";
  requestType: "demo" | "batch";
  grade: string;
  boardPreferred: string | null;
  subjects: string[];
  demoTimeSlot: string | null;
  notes: string;
  assignedBatchId: string | null;
  createdAt: string;
  updatedAt: string;
  batch: {
    id: string;
    name: string;
    startDate: string | null;
    availability: Record<string, any>;
    monthlyPrice: number | null;
  } | null;
  payment: {
    id: string;
    status: "pending" | "paid" | "failed" | "refunded";
    amount: number;
  } | null;
}
