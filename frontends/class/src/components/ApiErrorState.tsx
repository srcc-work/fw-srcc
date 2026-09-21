import React from "react";
import { Button } from "@/components/ui/Button";
import { InfoTriangle, RefreshCircle1Clockwise } from "@tailgrids/icons";

export interface ApiErrorStateProps {
    title?: string;
    message?: string;
    onRetry?: () => void;
}

export function ApiErrorState({
    title = "Something went wrong",
    message = "We couldn't connect to the server or fetch the data. Please check your internet connection and try again.",
    onRetry,
}: ApiErrorStateProps) {
    return (
        <div style={{ padding: "40px 20px", display: "flex", justifyContent: "center", alignItems: "center", minHeight: 250, width: "100%" }}>
            <div className="flex flex-col items-center gap-4" style={{ maxWidth: 400, textAlign: "center" }}>
                <span className="flex items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400" style={{ width: 64, height: 64 }}>
                    <InfoTriangle size={32} />
                </span>

                <div>
                    <p className="text-lg font-semibold mb-1 text-slate-900 dark:text-white">
                        {title}
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        {message}
                    </p>
                </div>

                {onRetry && (
                    <Button
                        leftSection={<RefreshCircle1Clockwise size={16} />}
                        variant="light"
                        color="red"
                        onClick={onRetry}
                        className="mt-1"
                    >
                        Try Again
                    </Button>
                )}
            </div>
        </div>
    );
}
