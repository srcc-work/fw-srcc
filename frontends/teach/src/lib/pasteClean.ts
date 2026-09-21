import type { ClipboardEvent } from "react";

// Teachers commonly copy question text from a source that renders math via
// MathJax/KaTeX (a PDF viewer, another quiz site, a rendered webpage) - those
// libraries put the underlying LaTeX source on the clipboard instead of the
// rendered glyph, so "÷" pastes as "\div" (or bare "div"), and standalone
// numbers that were inline math get wrapped in "$...$" delimiters. Neither is
// something a plain <input>/<textarea> paste can fix on its own - this
// normalizes the common cases back to what the teacher actually saw on screen.
const LATEX_SYMBOL_MAP: [RegExp, string][] = [
    [/\\div\b/g, "÷"],
    [/\\times\b/g, "×"],
    [/\\cdot\b/g, "·"],
    [/\\pm\b/g, "±"],
    [/\\mp\b/g, "∓"],
    [/\\leq\b/g, "≤"],
    [/\\geq\b/g, "≥"],
    [/\\neq\b/g, "≠"],
    [/\\approx\b/g, "≈"],
    [/\\infty\b/g, "∞"],
    [/\\sqrt\b/g, "√"],
    [/\\alpha\b/g, "α"],
    [/\\beta\b/g, "β"],
    [/\\pi\b/g, "π"],
    [/\\theta\b/g, "θ"],
    [/\\degree\b/g, "°"],
];

export function cleanMathPaste(text: string): string {
    let cleaned = text;
    for (const [pattern, symbol] of LATEX_SYMBOL_MAP) {
        cleaned = cleaned.replace(pattern, symbol);
    }
    // Strip $$...$$ / $...$ math-mode delimiters, keeping their contents -
    // this is what makes a lone pasted number show up as "$5$".
    cleaned = cleaned.replace(/\$\$([^$]*)\$\$/g, "$1").replace(/\$([^$]*)\$/g, "$1");
    return cleaned;
}

// Manual insertion (via execCommand) instead of just letting the browser's
// default paste through - that would insert the raw LaTeX-flavored text
// verbatim. execCommand still respects the current selection/cursor position,
// so this doesn't disturb normal editing.
export function handleCleanPaste(e: ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const raw = e.clipboardData.getData("text/plain");
    if (!raw) return;
    const cleaned = cleanMathPaste(raw);
    if (cleaned === raw) return; // nothing to normalize, let the default paste happen
    e.preventDefault();
    document.execCommand("insertText", false, cleaned);
}
