"use client";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { QRCodeSVG } from "qrcode.react";
import { Loader, Center, Text, Button, CopyButton, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconCopy, IconCheck, IconAlertTriangle, IconUserCheck } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { ApiErrorState } from "@/components/ApiErrorState";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export function ParentalControlSection({ token }: { token?: string }) {
    const { error, data, isLoading, mutate } = useSWR(token ? ["/student/parent-connect/status", token] : null, swrFetcher);
    const [generating, setGenerating] = useState(false);

    const connected = data?.connected;
    const parentName = data?.parentName;
    const url = data?.url;

    // Auto-generate the token on first visit if the student hasn't yet — the
    // create-if-missing endpoint is idempotent, so this is safe to call every
    // time the tab loads while not yet connected.
    useEffect(() => {
        if (!token || isLoading || connected || url || generating) return;
        setGenerating(true);
        apiFetch("/student/parent-connect/token", token, { method: "POST" })
            .then(() => mutate())
            .catch(() => {})
            .finally(() => setGenerating(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, isLoading, connected, url]);

    if (error) {
        return (
            <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                <ApiErrorState onRetry={() => mutate()} />
            </div>
        );
    }

    if (isLoading || generating) {
        return (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
                <Center py="xl">
                    <Loader size="sm" color="blue" />
                </Center>
            </div>
        );
    }

    if (connected) {
        return (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-6">Parental Control</h3>
                <div className="flex items-center gap-3 p-4 rounded-lg border border-teal-200 dark:border-teal-900/50 bg-teal-50 dark:bg-teal-900/20">
                    <IconUserCheck size={24} className="text-teal-600 dark:text-teal-400 shrink-0" />
                    <div>
                        <p className="font-medium text-slate-900 dark:text-white text-sm">Connected: {parentName || "Your parent"}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            This connection can't be changed from here - contact support if you need it updated.
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Parental Control</h3>
            <p className="text-sm text-slate-500 mb-6">
                Let a parent monitor your progress and pay for your courses. Share this QR code or link with them -
                once they connect, it becomes unusable.
            </p>

            {url ? (
                <div className="flex flex-col sm:flex-row items-center gap-6">
                    <div className="p-4 bg-white rounded-xl border border-slate-200">
                        <QRCodeSVG value={url} size={160} />
                    </div>
                    <div className="flex-1 w-full space-y-3">
                        <div className="flex items-center gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                            <Text size="xs" c="dimmed" className="truncate flex-1" style={{ fontFamily: "monospace" }}>
                                {url}
                            </Text>
                            <CopyButton value={url}>
                                {({ copied, copy }) => (
                                    <Tooltip label={copied ? "Copied" : "Copy link"}>
                                        <Button
                                            size="xs"
                                            variant="light"
                                            color={copied ? "teal" : "ocean"}
                                            leftSection={copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
                                            onClick={() => {
                                                copy();
                                                notifications.show({ title: "Copied", message: "Link copied to clipboard.", color: "teal" });
                                            }}
                                        >
                                            {copied ? "Copied" : "Copy"}
                                        </Button>
                                    </Tooltip>
                                )}
                            </CopyButton>
                        </div>
                        <div className="flex items-start gap-2 p-3 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-900/20">
                            <IconAlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            <Text size="xs" className="text-amber-800 dark:text-amber-300">
                                Don't share this QR code or link with anyone except your parent - treat it like a
                                password. Anyone with this link can connect as your parent.
                            </Text>
                        </div>
                    </div>
                </div>
            ) : (
                <Text size="sm" c="dimmed">Couldn't generate a connect link - try reloading this page.</Text>
            )}
        </div>
    );
}
