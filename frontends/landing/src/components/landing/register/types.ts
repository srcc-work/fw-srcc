export interface RegistrationState {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    state?: string | null;
    grade: string | null;
    status: "REGISTERED" | "REG_FEE_PAID" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
    registrationFeeAmount: number;
    regFeePaidAt: string | null;
    selectedCohortId: string | null;
    reviewNote: string | null;
    hasAdmissionDetails?: boolean;
}

export type WizardStep = "register" | "admission" | "counselling" | "fee" | "cohort" | "done";

declare global {
    interface Window {
        Razorpay: any;
    }
}

let checkoutScriptPromise: Promise<void> | null = null;

export function loadRazorpayCheckout(): Promise<void> {
    if (typeof window === "undefined") return Promise.resolve();
    if (window.Razorpay) return Promise.resolve();
    if (checkoutScriptPromise) return checkoutScriptPromise;
    checkoutScriptPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("Failed to load Razorpay checkout."));
        document.body.appendChild(script);
    });
    return checkoutScriptPromise;
}
