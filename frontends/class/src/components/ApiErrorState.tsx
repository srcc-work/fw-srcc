import React from "react";
import { InfoTriangle, RefreshCircle1Clockwise } from "@tailgrids/icons";

export interface ApiErrorStateProps {
    title?: string;
    message?: string;
    onRetry?: () => void;
}

/** Inline fault strip: status marker, message, and retry on one ruled row - no centered hero block. */
export function ApiErrorState({
    title = "Something went wrong",
    message = "We couldn't connect to the server or fetch the data. Please check your internet connection and try again.",
    onRetry,
}: ApiErrorStateProps) {
    return (
        <div role="alert" className="w-full py-6">
            <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-x-4 gap-y-3 border-y border-slate-200 py-4 dark:border-slate-800">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-red-600 text-white">
                    <InfoTriangle size={18} />
                </span>
                <div className="min-w-0 flex-1 basis-56">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{message}</p>
                </div>
                {onRetry && (
                    <button
                        type="button"
                        onClick={onRetry}
                        className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#11224E] px-4 py-2 text-sm font-semibold text-[#11224E] transition-colors hover:bg-[#11224E] hover:text-white dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                        <RefreshCircle1Clockwise size={16} />
                        Try again
                    </button>
                )}
            </div>
        </div>
    );
}
