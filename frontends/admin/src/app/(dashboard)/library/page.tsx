"use client";
import { useScreen } from "@/hooks/useScreen";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { OpenBook, Plus, Pencil1, Trash1, UserMultiple1, RefreshCircle1Clockwise, CheckCircle1, XmarkCircle2x } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Chip, BOOK_ISSUE_STATUS_TONE, BOOK_REQUEST_STATUS_TONE } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/FormFields";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useNotifications } from "@/lib/toast";
import { colors } from "@/theme/tokens";
import { BookFormModal, type LibraryBook } from "./components/BookFormModal";
import { BookDesk, BookLabels } from "./components/BookQr";
import { IssueBookModal } from "./components/IssueBookModal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface CirculationRow {
    id: string;
    bookId: string;
    bookTitle: string;
    studentId: string;
    studentName: string;
    issuedAt: string;
    dueAt: string;
    returnedAt: string | null;
    status: "ISSUED" | "OVERDUE" | "RETURNED";
    fineAmount: number;
}

interface RequestRow {
    id: string;
    bookId: string;
    bookTitle: string;
    studentId: string;
    studentName: string;
    requestedAt: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
}

export default function LibraryPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const token = session?.access_token || "";

    const { data: catalogData, isLoading: catalogLoading, mutate: mutateCatalog } = useSWR(
        token ? ["/library/books", token] : null,
        swrFetcher,
    );
    const { data: circulationData, isLoading: circLoading, mutate: mutateCirc } = useSWR(
        token ? ["/admin/library/circulation", token] : null,
        swrFetcher,
    );
    const { data: requestsData, isLoading: requestsLoading, mutate: mutateRequests } = useSWR(
        token ? ["/admin/library/requests", token] : null,
        swrFetcher,
    );
    const { data: formData } = useSWR(token ? ["/admin/batch-form-data", token] : null, swrFetcher);

    const books: LibraryBook[] = catalogData?.books || [];
    const issues: CirculationRow[] = circulationData?.issues || [];
    const requests: RequestRow[] = requestsData?.requests || [];
    const pendingRequestCount = requests.filter((r) => r.status === "PENDING").length;
    const studentOptions = useMemo(
        () => (formData?.students || []).map((s: any) => ({ value: s.id, label: `${s.fullName} (${s.email})` })),
        [formData],
    );
    const bookOptions = useMemo(
        () => books.filter((b) => b.availableCopies > 0).map((b) => ({ value: b.id, label: `${b.title} (${b.availableCopies} available)` })),
        [books],
    );

    const [activeTab, setActiveTab] = useState("catalog");
    const [formOpen, setFormOpen] = useScreen<"new" | LibraryBook | null>("book", null);
    const [issueOpen, setIssueOpen] = useScreen("issue-book", false);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [printing, setPrinting] = useState(false);
    // Set by scanning a book's QR label (/library?book=<id>).
    const [scannedId, setScannedId] = useState<string | null>(null);
    useEffect(() => setScannedId(new URLSearchParams(window.location.search).get("book")), []);
    const closeDesk = () => { setScannedId(null); window.history.replaceState(null, "", window.location.pathname); };
    const [deletingBook, setDeletingBook] = useState<LibraryBook | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [returning, setReturning] = useState<string | null>(null);
    const [resolving, setResolving] = useState<string | null>(null);

    const resolveRequest = async (id: string, action: "approve" | "reject") => {
        setResolving(id);
        try {
            const res = await apiFetch(`/admin/library/requests/${id}/${action}`, token, { method: "POST" });
            if (!res.success) throw new Error(res.error || `Failed to ${action} request`);
            notifications.show({ color: "teal", message: action === "approve" ? "Book issued to student." : "Request declined." });
            mutateRequests();
            mutateCatalog();
            mutateCirc();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || `Failed to ${action} request.` });
        } finally {
            setResolving(null);
        }
    };

    const stats = useMemo(() => {
        const totalCopies = books.reduce((s, b) => s + b.totalCopies, 0);
        const available = books.reduce((s, b) => s + b.availableCopies, 0);
        const overdue = issues.filter((i) => i.status === "OVERDUE").length;
        return { titles: books.length, totalCopies, available, overdue };
    }, [books, issues]);

    const catalogColumns: ManagementTableColumn<LibraryBook>[] = [
        {
            key: "title",
            label: "Book",
            render: (b) => (
                <div className="flex items-center gap-2.5">
                    <div
                        className="w-9 h-11 rounded overflow-hidden shrink-0 flex items-center justify-center"
                        style={{ backgroundColor: c.surface, border: `1px solid ${c.border}` }}
                    >
                        {b.coverImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={b.coverImageUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                            <OpenBook size={14} className="text-slate-400" />
                        )}
                    </div>
                    <div>
                        <p className="text-sm font-semibold">{b.title}</p>
                        <p className="text-xs" style={{ color: c.textMuted }}>{b.author || "Unknown author"}</p>
                    </div>
                </div>
            ),
        },
        { key: "category", label: "Category", render: (b) => b.category || "-" },
        { key: "isbn", label: "ISBN", render: (b) => b.isbn || "-" },
        {
            key: "copies",
            label: "Copies",
            render: (b) => (
                <span className="text-sm font-medium">
                    {b.availableCopies} / {b.totalCopies} <span style={{ color: c.textMuted }}>available</span>
                </span>
            ),
        },
        {
            key: "actions",
            label: "",
            render: (b) => (
                <div className="flex items-center justify-end gap-1.5">
                    <button type="button" onClick={() => setFormOpen(b)} className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10" style={{ color: c.textMuted }} aria-label="Edit book">
                        <Pencil1 size={15} />
                    </button>
                    <button type="button" onClick={() => setDeletingBook(b)} className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10" style={{ color: colors.danger }} aria-label="Delete book">
                        <Trash1 size={15} />
                    </button>
                </div>
            ),
        },
    ];

    const circulationColumns: ManagementTableColumn<CirculationRow>[] = [
        { key: "book", label: "Book", render: (i) => <span className="text-sm font-medium">{i.bookTitle}</span> },
        { key: "student", label: "Student", render: (i) => <span className="text-sm">{i.studentName}</span> },
        { key: "issuedAt", label: "Issued", render: (i) => new Date(i.issuedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) },
        { key: "dueAt", label: "Due", render: (i) => new Date(i.dueAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) },
        {
            key: "status",
            label: "Status",
            render: (i) => (
                <div className="flex items-center gap-1.5">
                    <Chip tone={BOOK_ISSUE_STATUS_TONE[i.status] ?? "neutral"}>{i.status}</Chip>
                    {i.fineAmount > 0 ? <span className="text-xs font-semibold" style={{ color: colors.danger }}>₹{i.fineAmount}</span> : null}
                </div>
            ),
        },
        {
            key: "actions",
            label: "",
            render: (i) =>
                i.status !== "RETURNED" ? (
                    <Button
                        size="xs"
                        variant="outline"
                        loading={returning === i.id}
                        leftSection={<RefreshCircle1Clockwise size={14} />}
                        onClick={async () => {
                            setReturning(i.id);
                            try {
                                const res = await apiFetch(`/admin/library/issues/${i.id}/return`, token, { method: "POST" });
                                if (!res.success) throw new Error(res.error || "Failed to mark returned");
                                notifications.show({ color: "teal", message: "Marked as returned." });
                                mutateCirc();
                                mutateCatalog();
                            } catch (err: any) {
                                notifications.show({ color: "red", message: err.message || "Failed to mark returned." });
                            } finally {
                                setReturning(null);
                            }
                        }}
                    >
                        Mark returned
                    </Button>
                ) : (
                    <span className="text-xs" style={{ color: c.textMuted }}>
                        {i.returnedAt ? new Date(i.returnedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-"}
                    </span>
                ),
        },
    ];

    const requestColumns: ManagementTableColumn<RequestRow>[] = [
        { key: "book", label: "Book", render: (r) => <span className="text-sm font-medium">{r.bookTitle}</span> },
        { key: "student", label: "Student", render: (r) => <span className="text-sm">{r.studentName}</span> },
        { key: "requestedAt", label: "Requested", render: (r) => new Date(r.requestedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) },
        { key: "status", label: "Status", render: (r) => <Chip tone={BOOK_REQUEST_STATUS_TONE[r.status] ?? "neutral"}>{r.status}</Chip> },
        {
            key: "actions",
            label: "",
            render: (r) =>
                r.status === "PENDING" ? (
                    <div className="flex items-center justify-end gap-1.5">
                        <Button
                            size="xs"
                            variant="outline"
                            color="gray"
                            loading={resolving === r.id}
                            leftSection={<XmarkCircle2x size={14} />}
                            onClick={() => resolveRequest(r.id, "reject")}
                        >
                            Decline
                        </Button>
                        <Button
                            size="xs"
                            loading={resolving === r.id}
                            leftSection={<CheckCircle1 size={14} />}
                            onClick={() => resolveRequest(r.id, "approve")}
                        >
                            Issue
                        </Button>
                    </div>
                ) : (
                    <span className="text-xs" style={{ color: c.textMuted }}>
                        {r.status === "APPROVED" ? "Issued" : "Declined"}
                    </span>
                ),
        },
    ];

    const doDeleteBook = async () => {
        if (!deletingBook) return;
        setDeleting(true);
        try {
            const res = await apiFetch(`/admin/library/books/${deletingBook.id}`, token, { method: "DELETE" });
            if (!res.success) throw new Error(res.error || "Failed to delete book");
            notifications.show({ color: "teal", message: "Book removed from catalog." });
            mutateCatalog();
            setDeletingBook(null);
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to delete book." });
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1280px] w-full mx-auto space-y-6">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <Tabs
                        value={activeTab}
                        onChange={setActiveTab}
                        items={[
                            { value: "catalog", label: "Catalog" },
                            { value: "circulation", label: "Circulation" },
                            { value: "requests", label: `Requests${pendingRequestCount > 0 ? ` (${pendingRequestCount})` : ""}` },
                        ]}
                    />
                </div>

                {activeTab === "catalog" && (
                    <div className="pt-2 flex flex-col gap-5">
                        <StatStrip>
                            <StatCard label="Titles" value={stats.titles} icon={<OpenBook size={20} />} />
                            <StatCard label="Total copies" value={stats.totalCopies} icon={<OpenBook size={20} />} />
                            <StatCard label="Available now" value={stats.available} icon={<OpenBook size={20} />} />
                        </StatStrip>
                        <ManagementTable
                            rows={books}
                            columns={catalogColumns}
                            getId={(b) => b.id}
                            getSearchText={(b) => `${b.title} ${b.author || ""} ${b.isbn || ""} ${b.category || ""}`}
                            searchPlaceholder="Search by title, author, or ISBN..."
                            emptyMessage="No books in the catalog yet."
                            isLoading={catalogLoading}
                            selectable
                            selectedIds={selected}
                            onSelectionChange={setSelected}
                            toolbar={<div className="flex flex-wrap gap-2"><Button variant="outline" disabled={selected.size === 0} onClick={() => setPrinting(true)}>Print QR labels</Button><Button leftSection={<Plus size={16} />} onClick={() => setFormOpen("new")}>Add book</Button></div>}
                        />
                    </div>
                )}

                {activeTab === "circulation" && (
                    <div className="pt-2 flex flex-col gap-5">
                        <StatStrip>
                            <StatCard label="Currently issued" value={issues.filter((i) => i.status !== "RETURNED").length} icon={<UserMultiple1 size={20} />} />
                            <StatCard label="Overdue" value={stats.overdue} icon={<UserMultiple1 size={20} />} />
                        </StatStrip>
                        <ManagementTable
                            rows={issues}
                            columns={circulationColumns}
                            getId={(i) => i.id}
                            getSearchText={(i) => `${i.bookTitle} ${i.studentName}`}
                            searchPlaceholder="Search by book or student..."
                            emptyMessage="No books issued yet."
                            isLoading={circLoading}
                            toolbar={<Button leftSection={<Plus size={16} />} onClick={() => setIssueOpen(true)}>Issue book</Button>}
                        />
                    </div>
                )}

                {activeTab === "requests" && (
                    <div className="pt-2 flex flex-col gap-5">
                        <StatStrip>
                            <StatCard label="Pending" value={pendingRequestCount} icon={<UserMultiple1 size={20} />} />
                            <StatCard label="Resolved" value={requests.length - pendingRequestCount} icon={<UserMultiple1 size={20} />} />
                        </StatStrip>
                        <ManagementTable
                            rows={requests}
                            columns={requestColumns}
                            getId={(r) => r.id}
                            getSearchText={(r) => `${r.bookTitle} ${r.studentName}`}
                            searchPlaceholder="Search by book or student..."
                            emptyMessage="No book requests yet."
                            isLoading={requestsLoading}
                        />
                    </div>
                )}
            </div>

            {formOpen && token && (
                <BookFormModal
                    token={token}
                    book={formOpen === "new" ? null : formOpen}
                    onClose={() => setFormOpen(null)}
                    onSaved={() => mutateCatalog()}
                />
            )}
            {printing && <BookLabels books={books.filter((b) => selected.has(b.id))} onDone={() => setPrinting(false)} />}
            {scannedId && books.some((b) => b.id === scannedId) && (
                <BookDesk
                    book={books.find((b) => b.id === scannedId)!}
                    issues={issues.filter((i) => i.bookId === scannedId && i.status !== "RETURNED")}
                    students={studentOptions}
                    onClose={closeDesk}
                    onChanged={() => { mutateCirc(); mutateCatalog(); }}
                />
            )}
            {issueOpen && token && (
                <IssueBookModal
                    token={token}
                    books={bookOptions}
                    students={studentOptions}
                    onClose={() => setIssueOpen(false)}
                    onIssued={() => { mutateCirc(); mutateCatalog(); }}
                />
            )}
            <ConfirmModal
                opened={!!deletingBook}
                onClose={() => setDeletingBook(null)}
                onConfirm={doDeleteBook}
                title="Remove book"
                message={deletingBook ? `Remove "${deletingBook.title}" from the catalog? This does not affect existing issued copies.` : ""}
                confirmLabel="Remove"
                loading={deleting}
                danger
            />
        </div>
    );
}
