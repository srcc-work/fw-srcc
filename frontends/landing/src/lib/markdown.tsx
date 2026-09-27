import type { ReactNode } from "react";

/** Tiny, dependency-free markdown renderer for admin-authored blog posts.
 * Builds React nodes (never raw HTML), so post bodies can't inject markup.
 * Supports: # / ## / ### headings, paragraphs, - / * bullet lists, 1. numbered
 * lists, > quotes, --- rules, **bold**, *italic*, `code`, [text](url). Links
 * are limited to http(s), mailto and site-relative targets. */

const SAFE_HREF = /^(https?:\/\/|mailto:|\/|#)/i;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
    const out: ReactNode[] = [];
    const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;
    let last = 0;
    let i = 0;
    for (const m of text.matchAll(re)) {
        const idx = m.index ?? 0;
        if (idx > last) out.push(text.slice(last, idx));
        const tok = m[0];
        const key = `${keyPrefix}-${i++}`;
        if (tok.startsWith("**")) out.push(<strong key={key}>{tok.slice(2, -2)}</strong>);
        else if (tok.startsWith("`")) out.push(<code key={key} className="rounded bg-slate-100 px-1.5 py-0.5 text-[0.9em]">{tok.slice(1, -1)}</code>);
        else if (tok.startsWith("[")) {
            const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok) ?? [];
            out.push(
                href && SAFE_HREF.test(href) ? (
                    <a key={key} href={href} className="font-semibold text-[#11224E] underline decoration-[#F87B1B] underline-offset-2 hover:text-[#F87B1B]">
                        {label}
                    </a>
                ) : (
                    tok
                ),
            );
        } else out.push(<em key={key}>{tok.slice(1, -1)}</em>);
        last = idx + tok.length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
}

export function renderMarkdown(source: string): ReactNode {
    const lines = source.replace(/\r\n/g, "\n").split("\n");
    const blocks: ReactNode[] = [];
    let i = 0;
    let n = 0;
    const key = () => `b${n++}`;

    while (i < lines.length) {
        const line = lines[i];
        if (!line.trim()) {
            i++;
            continue;
        }
        const heading = /^(#{1,3})\s+(.*)$/.exec(line);
        if (heading) {
            const level = heading[1].length;
            const cls = level === 1 ? "mt-10 text-3xl font-black text-[#11224E]" : level === 2 ? "mt-9 text-2xl font-black text-[#11224E]" : "mt-7 text-lg font-bold text-[#11224E]";
            const Tag = (`h${level + 1}`) as "h2" | "h3" | "h4";
            blocks.push(<Tag key={key()} className={cls}>{renderInline(heading[2], `h${n}`)}</Tag>);
            i++;
            continue;
        }
        if (/^---+$/.test(line.trim())) {
            blocks.push(<hr key={key()} className="my-8 border-slate-300" />);
            i++;
            continue;
        }
        if (/^>\s?/.test(line)) {
            const quote: string[] = [];
            while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ""));
            blocks.push(
                <blockquote key={key()} className="my-6 border-l-2 border-[#11224E] pl-5 text-slate-700 italic">
                    {renderInline(quote.join(" "), `q${n}`)}
                </blockquote>,
            );
            continue;
        }
        if (/^\s*[-*]\s+/.test(line)) {
            const items: string[] = [];
            while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ""));
            blocks.push(
                <ul key={key()} className="my-4 list-disc space-y-1.5 pl-6 text-slate-700">
                    {items.map((t, j) => <li key={j}>{renderInline(t, `u${n}-${j}`)}</li>)}
                </ul>,
            );
            continue;
        }
        if (/^\s*\d+\.\s+/.test(line)) {
            const items: string[] = [];
            while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ""));
            blocks.push(
                <ol key={key()} className="my-4 list-decimal space-y-1.5 pl-6 text-slate-700">
                    {items.map((t, j) => <li key={j}>{renderInline(t, `o${n}-${j}`)}</li>)}
                </ol>,
            );
            continue;
        }
        const para: string[] = [];
        while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|>\s?|\s*[-*]\s+|\s*\d+\.\s+|---+$)/.test(lines[i])) para.push(lines[i++]);
        blocks.push(<p key={key()} className="my-4 leading-relaxed text-slate-700">{renderInline(para.join(" "), `p${n}`)}</p>);
    }
    return <>{blocks}</>;
}
