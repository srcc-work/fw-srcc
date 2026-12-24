import { fmtDate } from "@/lib/format";

export interface DocumentContent { title: string; paragraphs: string[]; rows: [string, string][] }
export interface OfficeDocument { id: string; number: string; kind: string; personName: string; content: DocumentContent; issuedAt: string; cancelledAt: string | null; cancelReason: string | null }

/** The letter itself, the same in the preview and on paper. Inline styles, so it does not follow dark mode. */
export function DocumentPaper({ content, number, issuedAt }: { content: DocumentContent; number?: string; issuedAt?: string }) {
    return (
        <article style={{ background: "#fff", color: "#11224E", maxWidth: 680, margin: "0 auto", border: "1px solid #11224E", borderRadius: 12, padding: 32, fontSize: 14, lineHeight: 1.6 }}>
            <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, borderBottom: "1px solid #11224E", paddingBottom: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logo.png" alt="" style={{ height: 48 }} />
                    <span style={{ fontSize: 20, fontWeight: 800 }}>SRCC</span>
                </div>
                <div style={{ textAlign: "right", fontSize: 12 }}><p>{number ?? "Not issued yet"}</p><p>{fmtDate(issuedAt ?? new Date().toISOString())}</p></div>
            </header>
            <h2 style={{ textAlign: "center", fontSize: 20, fontWeight: 800, margin: "24px 0 16px" }}>{content.title}</h2>
            {content.paragraphs.map((p, i) => <p key={i} style={{ marginBottom: 12, whiteSpace: "pre-line" }}>{p}</p>)}
            <table style={{ width: "100%", borderCollapse: "collapse", margin: "16px 0 56px" }}>
                <tbody>
                    {content.rows.map(([k, v], i) => (
                        <tr key={i} style={{ borderBottom: "1px solid #E2E8F0", breakInside: "avoid" }}>
                            <th scope="row" style={{ textAlign: "left", fontWeight: 400, color: "#64748B", padding: "6px 12px 6px 0", width: "42%", verticalAlign: "top" }}>{k}</th>
                            <td style={{ padding: "6px 0", fontWeight: 500 }}>{v}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p style={{ textAlign: "right", fontSize: 12, color: "#64748B" }}>Authorised signature and seal</p>
        </article>
    );
}
