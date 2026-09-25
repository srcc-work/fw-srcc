declare global {
    interface Window {
        Razorpay: any;
    }
}

let checkoutScriptPromise: Promise<void> | null = null;

// Same dynamic-load pattern as landing's register/types.ts loadRazorpayCheckout
// - kept as its own copy here rather than a shared import since frontends in
// this monorepo don't share code across package boundaries.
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
