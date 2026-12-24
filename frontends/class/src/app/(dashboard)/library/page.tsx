"use client";

import { Paged } from "@/components/ui/Pager";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { StudySeat } from "./components/StudySeat";
import { OpenBook as IconLibrary, Search1 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatLine } from "@/components/ui/StatLine";
import { Chip, BOOK_ISSUE_STATUS_TONE, BOOK_REQUEST_STATUS_TONE } from "@/components/ui/Chip";
import { TextInput } from "@/components/ui/FormFields";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useStudentAction } from "@/hooks/useStudentAction";
import { Button } from "@/components/ui/Button";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { useNotifications } from "@/lib/toast";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Book {
    id: string;
    title: string;
    author: string | null;
    category: string | null;
    availableCopies: number;
    totalCopies: number;
    coverImageUrl: string | null;
}

interface Issue {
    id: string;
    bookId: string;
    bookTitle: string;
    bookAuthor: string | null;
    issuedAt: string;
    dueAt: string;
    returnedAt: string | null;
    status: "ISSUED" | "OVERDUE" | "RETURNED";
    fineAmount: number;
}

interface BookRequest {
    id: string;
    bookId: string;
    bookTitle: string;
    requestedAt: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
}

export default function LibraryPage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const notifications = useNotifications();
    const [query, setQuery] = useState("");
    const [requestingId, setRequestingId] = useState<string | null>(null);

    const { data: catalogData, isLoading: catalogLoading, mutate: mutateCatalog, error: catalogError } = useSWR(token ? ["/library/books", token] : null, swrFetcher);
    const { data: issuesData, isLoading: issuesLoading, error: issuesError } = useSWR(token ? ["/student/library/issues", token] : null, swrFetcher);
    const { data: requestsData, mutate: mutateRequests } = useSWR(token ? ["/student/library/requests", token] : null, swrFetcher);

    const books: Book[] = catalogData?.books || [];
    const issues: Issue[] = issuesData?.issues || [];
    const requests: BookRequest[] = requestsData?.requests || [];
    const pendingRequests = new Map(requests.filter((r) => r.status === "PENDING").map((r) => [r.bookId, r.id]));
    const confirm = useConfirm();
    const { run, busy } = useStudentAction();
    const cancelRequest = async (book: Book) => {
        if (await confirm({ title: "Cancel request", message: `Cancel your request for "${book.title}"?`, confirmLabel: "Cancel request", danger: false }) && await run("DELETE", `/student/library/requests/${pendingRequests.get(book.id)}`, undefined, "Request cancelled.")) mutateRequests();
    };

    const handleRequest = async (bookId: string) => {
        if (!token) return;
        setRequestingId(bookId);
        try {
            const res = await apiFetch("/student/library/requests", token, { method: "POST", body: JSON.stringify({ bookId }) });
            if (!res.success) throw new Error(res.error || "Failed to request book");
            notifications.show({ color: "teal", message: "Request sent - visit the circulation desk once approved." });
            mutateRequests();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to request book." });
        } finally {
            setRequestingId(null);
        }
    };

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return books;
        return books.filter((b) => b.title.toLowerCase().includes(q) || (b.author || "").toLowerCase().includes(q));
    }, [books, query]);

    const activeIssues = issues.filter((i) => i.status !== "RETURNED");
    const issuedBookIds = new Set(activeIssues.map((i) => i.bookId));

    return (
        <PageShell>
            <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 p-4 sm:p-6">
                <StatLine items={[{ label: "Books in catalog", value: books.length }, { label: "Currently issued", value: activeIssues.length }, { label: "Overdue", value: issues.filter((i) => i.status === "OVERDUE").length }]} />

                <StudySeat token={token || ""} />

                {(issuesError || issuesLoading || issues.length > 0) && (
                    <section>
                        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">
                            On your shelf <span className="ml-1 font-normal text-slate-400">{activeIssues.length}</span>
                        </h2>
                        {issuesError ? (
                            <ApiErrorState />
                        ) : issuesLoading ? (
                            <div className="flex justify-center py-6"><span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" /></div>
                        ) : (
                            <Paged rows={issues} size={8}>{(issues) => (
                            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                {issues.map((i) => {
                                    const due = new Date(i.dueAt);
                                    return (
                                        <li key={i.id} className="grid gap-x-5 gap-y-1 px-5 py-3.5 sm:grid-cols-[4.5rem_1fr_auto] sm:items-center">
                                            <div className="flex items-baseline gap-2 sm:block">
                                                <p className="text-xl font-bold leading-none tabular-nums text-[#11224E] dark:text-white">{due.getDate()}</p>
                                                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:mt-1">
                                                    {due.toLocaleDateString([], { month: "short" })} due
                                                </p>
                                            </div>
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{i.bookTitle}</p>
                                                <p className="text-xs text-slate-500">
                                                    {i.bookAuthor}
                                                    {i.fineAmount > 0 && <span className="font-medium text-red-600"> · ₹{i.fineAmount} fine</span>}
                                                </p>
                                            </div>
                                            <span className="self-start"><Chip tone={BOOK_ISSUE_STATUS_TONE[i.status]}>{i.status}</Chip></span>
                                        </li>
                                    );
                                })}
                            </ul>
                            )}</Paged>
                        )}
                    </section>
                )}

                <section>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">Catalogue</h2>
                        <div className="w-full sm:w-72">
                            <TextInput placeholder="Search title or author..." value={query} onChange={setQuery} leftSection={<Search1 size={15} />} />
                        </div>
                    </div>
                    {catalogError ? (
                        <ApiErrorState onRetry={() => mutateCatalog()} />
                    ) : catalogLoading ? (
                        <div className="flex justify-center py-8"><span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" /></div>
                    ) : filtered.length === 0 ? (
                        <EmptyState icon={<IconLibrary size={26} />} title="No books found" description="Try a different search term." />
                    ) : (
                        <Paged rows={filtered} size={12} resetKey={query}>{(filtered) => (
                        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                            {filtered.map((b) => {
                                const alreadyHave = issuedBookIds.has(b.id);
                                const alreadyRequested = pendingRequests.has(b.id);
                                return (
                                    <li key={b.id} className="grid gap-x-5 gap-y-2 px-5 py-3.5 sm:grid-cols-[1fr_9rem_10rem] sm:items-center">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{b.title}</p>
                                            <p className="truncate text-xs text-slate-500">
                                                {[b.author, b.category].filter(Boolean).join(" · ")}
                                            </p>
                                        </div>
                                        <p className={`text-xs font-semibold ${b.availableCopies > 0 ? "text-emerald-700" : "text-red-600"}`}>
                                            {b.availableCopies > 0 ? `${b.availableCopies} of ${b.totalCopies} in` : "All copies out"}
                                        </p>
                                        <div className="sm:text-right">
                                            {alreadyHave ? (
                                                <span className="text-xs font-semibold text-[#11224E] dark:text-white">With you</span>
                                            ) : alreadyRequested ? (
                                                <Button size="xs" variant="outline" color="gray" disabled={busy} onClick={() => cancelRequest(b)}>Cancel request</Button>
                                            ) : (
                                                <Button
                                                    size="xs"
                                                    variant="outline"
                                                    disabled={b.availableCopies < 1}
                                                    loading={requestingId === b.id}
                                                    onClick={() => handleRequest(b.id)}
                                                >
                                                    Request to issue
                                                </Button>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                        )}</Paged>
                    )}
                </section>
            </div>
        </PageShell>
    );
}
