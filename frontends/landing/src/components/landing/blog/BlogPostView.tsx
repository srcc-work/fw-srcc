import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { renderMarkdown } from "@/lib/markdown";
import type { BlogPost } from "@/lib/siteContent";
import { formatPostDate } from "./formatPostDate";

/** Server-rendered article: header in the masthead language, optional cover,
 * markdown body. No client JS needed. */
export function BlogPostView({ post }: { post: BlogPost }) {
    return (
        <article className="bg-white">
            <Container className="pt-12 pb-16 md:pt-16 md:pb-24">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                    <Link href="/blog" className="text-[#F87B1B] hover:underline">Blog</Link>
                    <span className="mx-2 opacity-60">/</span>
                    {formatPostDate(post.publishedAt)}
                </p>
                <h1 className="mt-5 max-w-4xl text-4xl sm:text-5xl font-black leading-[1.05] tracking-tight text-[#11224E]">{post.title}</h1>
                {post.excerpt && <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">{post.excerpt}</p>}
                {post.coverUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={post.coverUrl} alt="" className="mt-10 max-h-[28rem] w-full rounded-lg border border-slate-300 object-cover" />
                )}
                <div className="mt-10 max-w-2xl">{renderMarkdown(post.body)}</div>
                <div className="mt-12 border-t border-slate-300 pt-6">
                    <Link href="/blog" className="text-sm font-bold text-[#11224E] hover:text-[#F87B1B]">&larr; All posts</Link>
                </div>
            </Container>
        </article>
    );
}
