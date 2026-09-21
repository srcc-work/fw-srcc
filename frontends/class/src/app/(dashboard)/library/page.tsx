"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { OpenBook as IconLibrary, Search1, Book4, User2 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { Chip, BOOK_ISSUE_STATUS_TONE, BOOK_REQUEST_STATUS_TONE } from "@/components/ui/Chip";
import { TextInput } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { useNotifications } from "@/lib/toast";
import { BookCover } from "./components/BookCover";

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
    const pendingRequestBookIds = new Set(requests.filter((r) => r.status === "PENDING").map((r) => r.bookId));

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
            <div className="p-6 w-full flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <StatCard label="Books in Catalog" value={books.length} icon={<Book4 size={20} />} />
                    <StatCard label="Currently Issued" value={activeIssues.length} icon={<IconLibrary size={20} />} />
                    <StatCard label="Overdue" value={issues.filter((i) => i.status === "OVERDUE").length} icon={<IconLibrary size={20} />} />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-8 flex flex-col gap-4">
                        <TextInput placeholder="Search title or author..." value={query} onChange={setQuery} leftSection={<Search1 size={15} />} />
                        {catalogError ? (
                            <ApiErrorState onRetry={() => mutateCatalog()} />
                        ) : catalogLoading ? (
                            <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" /></div>
                        ) : filtered.length === 0 ? (
                            <EmptyState icon={<IconLibrary size={26} />} title="No books found" description="Try a different search term." />
        ) : (
                            <div className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-5 gap-3">
                                {filtered.map((b) => {
                                    const alreadyHave = issuedBookIds.has(b.id);
                                    const alreadyRequested = pendingRequestBookIds.has(b.id);
                                    return (
                                        <div
                                            key={b.id}
                                            className="group rounded-2xl border p-2.5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex flex-col gap-2 hover:border-[#11224E]/30 dark:hover:border-white/20 transition-colors"
                                        >
                                            {b.coverImageUrl ? (
                                                <div className="relative w-full aspect-[2/3] rounded-md overflow-hidden shrink-0 shadow-md">
                                                    <img src={b.coverImageUrl} alt={b.title} className="w-full h-full object-cover" />
                                                </div>
                                            ) : (
                                                <BookCover title={b.title} author={b.author} category={b.category} />
                                            )}
                                            <div className="flex flex-col gap-0.5 min-h-[2.75rem]">
                                                <p className="font-semibold text-xs text-slate-900 dark:text-white leading-snug line-clamp-2">{b.title}</p>
                                                {b.author && (
                                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                                                        <User2 size={10} className="shrink-0" />
                                                        {b.author}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-1 flex-wrap pt-1 border-t border-slate-100 dark:border-slate-800">
                                                <Chip tone={b.availableCopies > 0 ? "success" : "danger"}>
                                                    {b.availableCopies > 0 ? `${b.availableCopies} available` : "All out"}
                                                </Chip>
                                                {alreadyHave && <Chip tone="info" dot={false}>With you</Chip>}
                                            </div>
                                            {alreadyHave ? null : alreadyRequested ? (
                                                <Chip tone="warning" dot={false}>Requested</Chip>
                                            ) : (
                                                <Button
                                                    size="xs"
                                                    variant="outline"
                                                    disabled={b.availableCopies < 1}
                                                    loading={requestingId === b.id}
                                                    onClick={() => handleRequest(b.id)}
                                                    className="w-full !justify-center"
                                                >
                                                    Request to issue
                                                </Button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                        <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">My issued books ({activeIssues.length})</p>
                        {issuesError ? (
                            <ApiErrorState />
                        ) : issuesLoading ? (
                            <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" /></div>
                        ) : issues.length === 0 ? (
                            <EmptyState icon={<IconLibrary size={22} />} title="No books issued" description="Visit the circulation desk to borrow a book from the catalog." />
                        ) : (
                            <div className="flex flex-col gap-3">
                                {issues.map((i) => (
                                    <div key={i.id} className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{i.bookTitle}</p>
                                                {i.bookAuthor && <p className="text-xs text-slate-500">{i.bookAuthor}</p>}
                                            </div>
                                            <Chip tone={BOOK_ISSUE_STATUS_TONE[i.status]}>{i.status}</Chip>
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1">
                                            Due {new Date(i.dueAt).toLocaleDateString([], { day: "2-digit", month: "short" })}
                                            {i.fineAmount > 0 && <span className="text-rose-600 dark:text-rose-400 font-medium"> · ₹{i.fineAmount} fine</span>}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </PageShell>
    );
}
