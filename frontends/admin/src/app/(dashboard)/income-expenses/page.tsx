"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { BarChart2, Download1, HandTakingCoins, Pencil1, Plus, Trash1, Wallet2 } from "@tailgrids/icons";
import { CompareChart } from "@/components/charts/CompareChart";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select, TextInput } from "@/components/ui/FormFields";
import { LIST, ListCard, MUTED, ROW } from "@/components/ui/ListCard";
import { Panel } from "@/components/ui/Panel";
import { RecordForm } from "@/components/ui/RecordForm";
import { StatGrid, StatTile } from "@/components/ui/StatTile";
import { Page } from "@/components/workspace/Page";
import { usePagedList, usePortalAction, usePortalData } from "@/hooks/usePortalApi";
import { fmtDate, inr, isoToday } from "@/lib/format";

interface Expense { id: string; spentOn: string; category: string; description: string; amount: number; paymentMode: string; paidTo: string | null; reference: string | null; recordedByName: string | null }
interface Statement { income: { key: string; amount: number }[]; costs: { key: string; amount: number }[]; months: { month: string; income: number; expenses: number }[]; totalIncome: number; totalCosts: number; surplus: number }

const LABELS: Record<string, string> = {
    FEES: "Student fees", STUDY_ROOM: "Study room", REGISTRATION: "Registration fees", TEACHER_PAY: "Teacher salaries and payouts",
    RENT: "Rent", SALARIES: "Office salaries", UTILITIES: "Electricity, water, internet", STATIONERY: "Stationery and printing", BOOKS: "Books", MARKETING: "Advertising", SOFTWARE: "Software", REPAIRS: "Repairs", TRAVEL: "Travel", EVENTS: "Events", TAXES: "Taxes and licences", OTHER: "Other",
};
const CATEGORIES = Object.entries(LABELS).slice(4).map(([value, label]) => ({ value, label }));
const MODES = [["CASH", "Cash"], ["UPI", "UPI"], ["CARD", "Card"], ["CHEQUE", "Cheque"], ["BANK_TRANSFER", "Bank transfer"]].map(([value, label]) => ({ value, label }));

/** The periods an Indian institute asks for. The financial year starts on 1 April. */
function periods() {
    const today = isoToday(), [y, m] = today.split("-").map(Number), start = m >= 4 ? y : y - 1;
    const last = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
    return [
        { value: "MONTH", label: "This month", from: `${today.slice(0, 7)}-01`, to: today }, { value: "LAST", label: "Last month", from: `${last.slice(0, 7)}-01`, to: last },
        { value: "YEAR", label: `Financial year ${start}-${String(start + 1).slice(2)}`, from: `${start}-04-01`, to: today },
        { value: "PREVIOUS", label: `Financial year ${start - 1}-${String(start).slice(2)}`, from: `${start - 1}-04-01`, to: `${start}-03-31` },
        { value: "CUSTOM", label: "Choose dates", from: "", to: "" },
    ];
}

function Breakdown({ title, rows, total, empty }: { title: string; rows: { key: string; amount: number }[]; total: number; empty: string }) {
    const shown = rows.filter((r) => r.amount !== 0);
    return (
        <Panel title={title}>
            {shown.length === 0 ? <p className={MUTED}>{empty}</p> : (
                <table className="w-full text-sm"><tbody>
                    {shown.map((r) => <tr key={r.key} className="border-b border-slate-100 dark:border-slate-800"><td className="py-2.5 pr-3">{LABELS[r.key] ?? r.key}</td><td className="py-2.5 text-right font-semibold tabular-nums">{inr(r.amount)}</td></tr>)}
                    <tr><th scope="row" className="pt-3 text-left">Total</th><td className="pt-3 text-right text-base font-bold tabular-nums">{inr(total)}</td></tr>
                </tbody></table>
            )}
        </Panel>
    );
}

export default function IncomeExpensesPage() {
    const options = periods();
    const [pick, setPick] = useState("YEAR");
    const [custom, setCustom] = useState({ from: `${isoToday().slice(0, 7)}-01`, to: isoToday() });
    const [category, setCategory] = useState<string | null>(null);
    const [editing, setEditing] = useScreen<Expense | "new" | null>("expense", null, (id) => list.data?.expenses.find((x) => x.id === id));
    const range = pick === "CUSTOM" ? custom : options.find((o) => o.value === pick)!;
    const ok = !!range.from && !!range.to && range.from <= range.to;
    const statement = usePortalData<Statement>(ok ? `/admin/income-statement?from=${range.from}&to=${range.to}` : null);
    const list = usePagedList<{ expenses: Expense[]; totalAmount: number }>("/admin/expenses", { from: ok ? range.from : options[0].from, to: ok ? range.to : options[0].to, category }, 15);
    const { run } = usePortalAction();
    const confirm = useConfirm();
    const s = statement.data, old = editing === "new" ? null : editing;
    const refresh = () => { list.mutate(); statement.mutate(); };
    const remove = async (e: Expense) => { if (await confirm({ title: "Delete expense", message: `Delete ${inr(e.amount)} for "${e.description}"? The totals change with it.`, confirmLabel: "Delete" }) && (await run("DELETE", `/admin/expenses/${e.id}`, undefined, "Expense deleted."))) refresh(); };
    const download = () => {
        const rows = [["Income"], ...s!.income.map((r) => [LABELS[r.key], r.amount]), ["Total income", s!.totalIncome], [], ["Expenses"], ...s!.costs.map((r) => [LABELS[r.key], r.amount]), ["Total expenses", s!.totalCosts], [], ["Surplus", s!.surplus]];
        const url = URL.createObjectURL(new Blob(["\uFEFF" + rows.map((r) => r.map((c) => `"${c}"`).join(",")).join("\r\n")], { type: "text/csv" }));
        Object.assign(document.createElement("a"), { href: url, download: `income-and-expenses-${range.from}-to-${range.to}.csv` }).click();
        URL.revokeObjectURL(url);
    };
    return (
        <Page>
            <div className="flex flex-wrap items-end gap-3">
                <Select label="Period" data={options.map(({ value, label }) => ({ value, label }))} value={pick} onChange={(v) => setPick(v ?? "YEAR")} className="w-full sm:w-60" />
                {pick === "CUSTOM" && <><TextInput label="From" type="date" value={custom.from} onChange={(from) => setCustom({ ...custom, from })} /><TextInput label="To" type="date" value={custom.to} onChange={(to) => setCustom({ ...custom, to })} error={ok ? undefined : "This must not be before From."} /></>}
                <span className="flex gap-2 sm:ml-auto"><Button variant="outline" leftSection={<Download1 size={16} />} disabled={!s} onClick={download}>Download</Button><Button leftSection={<Plus size={16} />} onClick={() => setEditing("new")}>Add expense</Button></span>
            </div>
            {s && (
                <>
                    <StatGrid>
                        <StatTile label="Money in" value={inr(s.totalIncome)} hint="Fees and study room, once paid" icon={<Wallet2 />} />
                        <StatTile label="Money out" value={inr(s.totalCosts)} hint="Teacher pay and expenses" icon={<HandTakingCoins />} />
                        <StatTile label={s.surplus < 0 ? "Shortfall" : "Surplus"} value={inr(Math.abs(s.surplus))} hint={s.surplus < 0 ? "More went out than came in" : s.totalIncome > 0 ? `${Math.round((s.surplus / s.totalIncome) * 100)}% of money in` : "Money in minus money out"} icon={<BarChart2 />} />
                    </StatGrid>
                    {s.months.length > 1 && <Panel title="Month by month" note="Counted on the day the money was paid"><CompareChart data={s.months.map((m) => ({ month: new Date(`${m.month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" }), "Money in": m.income, "Money out": m.expenses }))} dataKey="month" series={[{ name: "Money in", color: "#F87B1B" }, { name: "Money out", color: "#11224E" }]} h={260} valueFormatter={inr} /></Panel>}
                    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2"><Breakdown title="Money in" rows={s.income} total={s.totalIncome} empty="No money came in during this period." /><Breakdown title="Money out" rows={s.costs} total={s.totalCosts} empty="No money went out during this period." /></div>
                </>
            )}
            <h2 className="pt-2 text-base font-bold text-[#11224E] dark:text-white">Expenses{list.data && list.total > 0 && <span className="ml-2 text-sm font-medium text-slate-500 dark:text-slate-400">{list.total} entries, {inr(list.data.totalAmount)}</span>}</h2>
            <ListCard list={list} placeholder="Search expenses" filtered={!!category} filters={<Select placeholder="Any category" data={CATEGORIES} value={category} onChange={setCategory} clearable className="w-full sm:w-60" />}
                empty={<EmptyState icon={<HandTakingCoins />} title="No expenses in this period" description="Add rent, bills and other costs, and the surplus above is worked out for you." action={<Button onClick={() => setEditing("new")}>Add expense</Button>} />}>
                <ul className={LIST}>
                    {list.data?.expenses.map((e) => (
                        <li key={e.id} className={ROW}>
                            <div className="min-w-0 flex-1 basis-52"><p className="break-words text-sm font-semibold text-[#11224E] dark:text-white">{e.description}</p><p className="text-xs text-slate-500 dark:text-slate-400">{[fmtDate(e.spentOn), LABELS[e.category], e.paidTo, MODES.find((m) => m.value === e.paymentMode)?.label, e.reference].filter(Boolean).join(", ")}</p></div>
                            <span className="font-bold tabular-nums">{inr(e.amount)}</span>
                            <span className="flex gap-1"><Button size="xs" variant="subtle" aria-label={`Edit ${e.description}`} onClick={() => setEditing(e)}><Pencil1 size={15} /></Button><Button size="xs" variant="subtle" aria-label={`Delete ${e.description}`} onClick={() => remove(e)}><Trash1 size={15} /></Button></span>
                        </li>
                    ))}
                </ul>
            </ListCard>
            {editing && (
                <RecordForm title={old ? "Edit expense" : "Add expense"} saveLabel="Save expense" initial={old ?? { spentOn: isoToday(), paymentMode: "UPI" }} onClose={() => setEditing(null)}
                    fields={[
                        { name: "description", label: "What it was for", required: true, maxLength: 200, placeholder: "Electricity bill for November" },
                        { name: "amount", label: "Amount in ₹", type: "number", required: true, min: 1, max: 10_000_000, half: true }, { name: "spentOn", label: "Date", type: "date", required: true, half: true },
                        { name: "category", label: "Category", type: "select", required: true, options: CATEGORIES, half: true }, { name: "paymentMode", label: "Paid by", type: "select", required: true, options: MODES, half: true },
                        { name: "paidTo", label: "Paid to (optional)", maxLength: 120, half: true }, { name: "reference", label: "Bill or reference number (optional)", maxLength: 80, half: true },
                    ]}
                    check={(v) => (v.spentOn > isoToday() ? { spentOn: "The date cannot be in the future." } : {})}
                    onSave={async (v) => { const res = await run(old ? "PUT" : "POST", old ? `/admin/expenses/${old.id}` : "/admin/expenses", v, "Expense saved."); if (res) refresh(); return !!res; }} />
            )}
        </Page>
    );
}
