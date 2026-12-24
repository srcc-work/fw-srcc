import { fetchBlogPosts, fetchCatalogue, fetchSeo, fetchSiteContent } from "@/lib/siteContent";
import { SITE_URL } from "@/lib/siteUrl";

export const revalidate = 3600;

/** Plain-text summary for AI assistants (llmstxt.org), built from live content. */
export async function GET() {
    const [seo, classes, posts, content] = await Promise.all([fetchSeo("home"), fetchCatalogue(), fetchBlogPosts(), fetchSiteContent()]);
    const line = (s: string) => s.replace(/\s+/g, " ").trim();
    const out = [`# ${line(seo.title)}`, "", `> ${line(seo.description)}`, "", "## Pages", "",
        ...[["Classes and fees", "/courses"], ["About", "/about"], ["Teachers", "/team"], ["Results", "/results"], ["Admission form", "/register"], ["Contact", "/contact"]].map(([l, p]) => `- [${l}](${SITE_URL}${p})`)];
    if (classes?.length) out.push("", "## Classes", "", ...classes.map((c) => `- ${line(c.name)}: ${c.subjects.join(", ")}. Fee Rs ${c.fee.toLocaleString("en-IN")} a month.`));
    if (content?.faqs?.length) out.push("", "## Common questions", "", ...content.faqs.map((f) => `- ${line(f.question)} ${line(f.answer)}`));
    if (posts?.length) out.push("", "## Articles", "", ...posts.slice(0, 50).map((p) => `- [${line(p.title)}](${SITE_URL}/blog/${p.slug})${p.excerpt ? `: ${line(p.excerpt)}` : ""}`));
    return new Response(out.join("\n") + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
