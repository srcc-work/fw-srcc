"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { NumberInput, SegmentedControl, Select, Tabs, TextInput } from "@/components/ui/FormFields";
import { compoundInterest, depreciation, emi, evaluate, gst, simpleInterest, trialBalance, type JournalEntry } from "@/lib/commerceMath";
import { fmtDate, isoToday } from "@/lib/format";

type Num = number | "";
const money = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const card = "rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900";
const th = "px-3 py-2 text-left text-xs font-semibold text-slate-600 dark:text-slate-300";
const td = "px-3 py-2 tabular-nums";

function Results({ rows }: { rows: [string, string][] }) {
    return (
        <dl className="mt-5 divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {rows.map(([k, v], i) => <div key={k} className={`flex justify-between gap-4 py-2.5 ${i === rows.length - 1 ? "text-lg font-bold" : "text-sm"}`}><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
        </dl>
    );
}
const Fields = ({ children }: { children: ReactNode }) => <div className="grid gap-4 sm:grid-cols-3">{children}</div>;

const KEYS = ["C", "(", ")", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "%", "="];
function Calculator() {
    const [expr, setExpr] = useState("");
    const [error, setError] = useState(false);
    const [history, setHistory] = useState<{ expr: string; value: string }[]>([]);
    const solve = () => {
        try {
            const value = String(evaluate(expr));
            setHistory((h) => [{ expr, value }, ...h].slice(0, 20));
            setExpr(value); setError(false);
        } catch { setError(true); }
    };
    const press = (k: string) => { setError(false); if (k === "C") setExpr(""); else if (k === "=") solve(); else setExpr((e) => e + k); };
    return (
        <div className="grid items-start gap-5 md:grid-cols-[320px_1fr]">
            <form className={card} onSubmit={(e) => { e.preventDefault(); solve(); }}>
                <input aria-label="Sum" autoComplete="off" inputMode="decimal" value={expr} onChange={(e) => { setExpr(e.target.value); setError(false); }} placeholder="0" className="mb-1 h-14 w-full rounded-lg border border-slate-300 bg-transparent px-3 text-right text-2xl font-semibold tabular-nums dark:border-slate-700" />
                <p role="status" className="mb-2 h-5 text-right text-xs text-red-600">{error ? "Check the sum and try again" : ""}</p>
                <div className="grid grid-cols-4 gap-2">
                    {KEYS.map((k) => <button key={k} type="button" onClick={() => press(k)} aria-label={k === "C" ? "Clear" : k} className={`h-12 rounded-lg text-lg font-semibold ${k === "=" ? "bg-[#F87B1B] text-white" : /[0-9.]/.test(k) ? "border border-slate-200 dark:border-slate-700" : "bg-[#11224E] text-white"}`}>{k}</button>)}
                </div>
            </form>
            <section className={card}>
                <h2 className="text-sm font-semibold">Working</h2>
                {history.length === 0 ? <p className="mt-2 text-sm text-slate-500">Each answer is kept here so you can show the steps. Brackets, percentages and powers (2^10) work.</p> :
                    <ol className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">{history.map((h, i) => <li key={history.length - i}><button type="button" onClick={() => setExpr(h.expr)} className="flex w-full justify-between gap-4 py-2 text-left text-sm tabular-nums"><span className="text-slate-500">{h.expr}</span><strong>{h.value}</strong></button></li>)}</ol>}
            </section>
        </div>
    );
}

function Gst() {
    const [amount, setAmount] = useState<Num>(1000);
    const [rate, setRate] = useState("18");
    const [mode, setMode] = useState("add");
    const [supply, setSupply] = useState("intra");
    const g = gst(Number(amount), Number(rate), mode === "remove");
    return (
        <div className={card}>
            <div className="mb-4 flex flex-wrap gap-3">
                <SegmentedControl value={mode} onChange={setMode} data={[{ value: "add", label: "Add GST" }, { value: "remove", label: "Price includes GST" }]} />
                <SegmentedControl value={supply} onChange={setSupply} data={[{ value: "intra", label: "Within state" }, { value: "inter", label: "Between states" }]} />
            </div>
            <Fields><NumberInput label="Amount (₹)" min={0} value={amount} onChange={setAmount} /><Select label="GST rate" value={rate} onChange={(v) => setRate(v ?? "18")} data={["0", "3", "5", "12", "18", "28", "40"].map((r) => ({ value: r, label: `${r}%` }))} /></Fields>
            <Results rows={[["Taxable value", money(g.taxable)], ...(supply === "intra" ? [[`CGST ${Number(rate) / 2}%`, money(g.half)], [`SGST ${Number(rate) / 2}%`, money(g.half)]] as [string, string][] : [[`IGST ${rate}%`, money(g.tax)]] as [string, string][]), ["Invoice total", money(g.total)]]} />
        </div>
    );
}

function Interest() {
    const [p, setP] = useState<Num>(100000);
    const [r, setR] = useState<Num>(10);
    const [y, setY] = useState<Num>(3);
    const [n, setN] = useState("1");
    const [P, R, Y] = [Number(p), Number(r), Number(y)];
    const si = simpleInterest(P, R, Y), ci = compoundInterest(P, R, Y, Number(n)), months = Math.round(Y * 12);
    return (
        <div className={card}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <NumberInput label="Principal (₹)" min={0} value={p} onChange={setP} /><NumberInput label="Rate (% a year)" min={0} value={r} onChange={setR} /><NumberInput label="Years" min={0} value={y} onChange={setY} />
                <Select label="Compounded" value={n} onChange={(v) => setN(v ?? "1")} data={[{ value: "1", label: "Yearly" }, { value: "2", label: "Half-yearly" }, { value: "4", label: "Quarterly" }, { value: "12", label: "Monthly" }]} />
            </div>
            <Results rows={[["Simple interest", money(si)], ["Amount with simple interest", money(P + si)], ["Compound interest", money(ci)], ["Amount with compound interest", money(P + ci)], ["Monthly EMI on this loan", months > 0 ? money(emi(P, R, months)) : "-"]]} />
        </div>
    );
}

function Depreciation() {
    const [method, setMethod] = useState("SLM");
    const [cost, setCost] = useState<Num>(100000);
    const [scrap, setScrap] = useState<Num>(10000);
    const [years, setYears] = useState<Num>(5);
    const [rate, setRate] = useState<Num>(15);
    const rows = depreciation(method as "SLM" | "WDV", Number(cost), Number(scrap), Math.min(50, Math.floor(Number(years))), Number(rate));
    return (
        <div className={card}>
            <SegmentedControl className="mb-4" value={method} onChange={setMethod} data={[{ value: "SLM", label: "Straight line" }, { value: "WDV", label: "Written down value" }]} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><NumberInput label="Cost (₹)" min={0} value={cost} onChange={setCost} /><NumberInput label="Scrap value (₹)" min={0} value={scrap} onChange={setScrap} /><NumberInput label="Life (years)" min={1} max={50} value={years} onChange={setYears} />{method === "WDV" && <NumberInput label="Rate (%)" min={0} max={100} value={rate} onChange={setRate} />}</div>
            <div className="mt-5 overflow-x-auto"><table className="w-full text-sm"><thead><tr>{["Year", "Opening value", "Depreciation", "Closing value"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                <tbody>{rows.map((r) => <tr key={r.year} className="border-t border-slate-200 dark:border-slate-800"><td className={td}>{r.year}</td><td className={td}>{money(r.opening)}</td><td className={td}>{money(r.charge)}</td><td className={td}>{money(r.closing)}</td></tr>)}</tbody></table></div>
        </div>
    );
}

const JOURNAL_KEY = "srcc-class-journal";
const blank = () => ({ date: isoToday(), debit: "", credit: "", amount: "" as Num, narration: "" });
function Journal() {
    const [entries, setEntries] = useState<JournalEntry[] | null>(null);
    const [f, setF] = useState(blank);
    // Kept on this device so a refresh mid-class loses nothing.
    useEffect(() => { try { setEntries(JSON.parse(localStorage.getItem(JOURNAL_KEY) || "[]")); } catch { setEntries([]); } }, []);
    useEffect(() => { if (entries) localStorage.setItem(JOURNAL_KEY, JSON.stringify(entries)); }, [entries]);
    const list = entries ?? [];
    const tb = trialBalance(list);
    const same = !!f.debit.trim() && f.debit.trim().toLowerCase() === f.credit.trim().toLowerCase();
    const ready = f.debit.trim() && f.credit.trim() && Number(f.amount) > 0 && !same;
    const add = (e: React.FormEvent) => { e.preventDefault(); if (!ready) return; setEntries([...list, { ...f, id: crypto.randomUUID(), amount: Number(f.amount) }]); setF({ ...blank(), date: f.date }); };
    return (
        <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
            <section className={card}>
                <h2 className="mb-3 text-sm font-semibold">Journal</h2>
                <form onSubmit={add} className="grid gap-3 sm:grid-cols-2">
                    <TextInput label="Debit account" placeholder="Cash" value={f.debit} onChange={(debit) => setF({ ...f, debit })} /><TextInput label="Credit account" placeholder="Capital" value={f.credit} onChange={(credit) => setF({ ...f, credit })} error={same ? "Use a different account" : undefined} />
                    <NumberInput label="Amount (₹)" min={0} value={f.amount} onChange={(amount) => setF({ ...f, amount })} /><TextInput label="Date" type="date" value={f.date} onChange={(date) => setF({ ...f, date })} />
                    <TextInput className="sm:col-span-2" label="Narration" placeholder="Being capital introduced" value={f.narration} onChange={(narration) => setF({ ...f, narration })} />
                    <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={!ready}>Add entry</Button>{list.length > 0 && <Button type="button" variant="outline" color="gray" onClick={() => { if (confirm("Clear all journal entries on this device?")) setEntries([]); }}>Clear all</Button>}</div>
                </form>
                <ol className="mt-5 divide-y divide-slate-200 text-sm dark:divide-slate-800">
                    {list.map((e) => (
                        <li key={e.id} className="py-3">
                            <div className="flex justify-between gap-3"><span className="font-medium">{e.debit} A/c Dr.</span><span className="tabular-nums">{money(e.amount)}</span></div>
                            <div className="flex justify-between gap-3 pl-6"><span>To {e.credit} A/c</span><span className="tabular-nums">{money(e.amount)}</span></div>
                            <div className="mt-1 flex justify-between gap-3 text-xs text-slate-500"><span>{fmtDate(e.date)}{e.narration ? ` (${e.narration})` : ""}</span><button type="button" className="font-medium text-red-600" onClick={() => setEntries(list.filter((x) => x.id !== e.id))}>Remove</button></div>
                        </li>
                    ))}
                </ol>
            </section>
            <section className={card}>
                <h2 className="mb-3 text-sm font-semibold">Trial balance</h2>
                {tb.rows.length === 0 ? <p className="text-sm text-slate-500">Account balances appear here as you add entries.</p> : (
                    <table className="w-full text-sm"><thead><tr>{["Account", "Debit", "Credit"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                        <tbody>{tb.rows.map((r) => <tr key={r.name} className="border-t border-slate-200 dark:border-slate-800"><td className="px-3 py-2">{r.name}</td><td className={td}>{r.debit ? money(r.debit) : ""}</td><td className={td}>{r.credit ? money(r.credit) : ""}</td></tr>)}
                            <tr className="border-t-2 border-[#11224E] font-bold dark:border-slate-400"><td className="px-3 py-2">Total</td><td className={td}>{money(tb.debit)}</td><td className={td}>{money(tb.credit)}</td></tr></tbody></table>
                )}
            </section>
        </div>
    );
}

const TOOLS = [
    { value: "calc", label: "Calculator", view: <Calculator /> }, { value: "journal", label: "Journal and trial balance", view: <Journal /> }, { value: "gst", label: "GST", view: <Gst /> },
    { value: "interest", label: "Interest and EMI", view: <Interest /> }, { value: "dep", label: "Depreciation", view: <Depreciation /> },
];
export function ClassTools() {
    const [tool, setTool] = useState("calc");
    return (
        <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 sm:p-6">
            <Tabs value={tool} onChange={setTool} items={TOOLS.map(({ value, label }) => ({ value, label }))} />
            {TOOLS.find((t) => t.value === tool)?.view}
        </div>
    );
}
