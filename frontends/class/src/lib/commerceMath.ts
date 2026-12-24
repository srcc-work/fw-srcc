// Pure calculations behind the class tools page. Amounts are rounded to paise only for display.

/** Evaluates + - * / %, powers and brackets without eval. "18%" means 0.18. Throws on bad input. */
export function evaluate(input: string): number {
    const src = input.replace(/[×x]/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,/g, "").replace(/\s+/g, "");
    let i = 0;
    const fail = (): never => { throw new Error("Check the sum"); };
    const atom = (): number => {
        if (src[i] === "(") { i++; const v = sum(); if (src[i++] !== ")") fail(); return v; }
        const m = /^(\d+\.?\d*|\.\d+)/.exec(src.slice(i));
        if (!m) return fail();
        i += m[0].length;
        return Number(m[0]);
    };
    const postfix = () => { let v = atom(); while (src[i] === "%") { i++; v /= 100; } return v; };
    const power = (): number => { const b = postfix(); if (src[i] === "^") { i++; return b ** unary(); } return b; };
    const unary = (): number => { if (src[i] === "-") { i++; return -unary(); } if (src[i] === "+") { i++; return unary(); } return power(); };
    const product = () => { let v = unary(); while (src[i] === "*" || src[i] === "/") { const op = src[i++]; const r = unary(); v = op === "*" ? v * r : v / r; } return v; };
    const sum = (): number => { let v = product(); while (src[i] === "+" || src[i] === "-") { const op = src[i++]; const r = product(); v = op === "+" ? v + r : v - r; } return v; };
    if (!src) fail();
    const out = sum();
    if (i !== src.length || !Number.isFinite(out)) fail();
    return Number(out.toPrecision(14));
}

export function gst(amount: number, rate: number, inclusive: boolean) {
    const taxable = inclusive ? amount / (1 + rate / 100) : amount;
    const tax = (taxable * rate) / 100;
    return { taxable, tax, half: tax / 2, total: taxable + tax };
}

export const simpleInterest = (p: number, r: number, years: number) => (p * r * years) / 100;
export const compoundInterest = (p: number, r: number, years: number, perYear: number) => p * (1 + r / 100 / perYear) ** (perYear * years) - p;
export function emi(p: number, r: number, months: number) {
    const m = r / 1200;
    return m === 0 ? p / months : (p * m * (1 + m) ** months) / ((1 + m) ** months - 1);
}

export function depreciation(method: "SLM" | "WDV", cost: number, scrap: number, years: number, rate: number) {
    const rows: { year: number; opening: number; charge: number; closing: number }[] = [];
    let opening = cost;
    for (let year = 1; year <= years; year++) {
        const charge = method === "SLM" ? (cost - scrap) / years : Math.min((opening * rate) / 100, Math.max(0, opening - scrap));
        rows.push({ year, opening, charge, closing: opening - charge });
        opening -= charge;
    }
    return rows;
}

export interface JournalEntry { id: string; date: string; debit: string; credit: string; amount: number; narration: string }

/** Posts entries to accounts and nets each one, as in a trial balance. */
export function trialBalance(entries: JournalEntry[]) {
    const net = new Map<string, { name: string; paise: number }>();
    const post = (account: string, paise: number) => {
        const key = account.trim().toLowerCase();
        const row = net.get(key) ?? { name: account.trim(), paise: 0 };
        row.paise += paise;
        net.set(key, row);
    };
    for (const e of entries) { const p = Math.round(e.amount * 100); post(e.debit, p); post(e.credit, -p); }
    const rows = [...net.values()].filter((r) => r.paise !== 0).sort((a, b) => a.name.localeCompare(b.name))
        .map((r) => ({ name: r.name, debit: r.paise > 0 ? r.paise / 100 : 0, credit: r.paise < 0 ? -r.paise / 100 : 0 }));
    return { rows, debit: rows.reduce((s, r) => s + r.debit, 0), credit: rows.reduce((s, r) => s + r.credit, 0) };
}
