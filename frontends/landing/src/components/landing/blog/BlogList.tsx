"use client";

import useSWR from "swr";
import Link from "next/link";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { clientJsonFetcher, type BlogPostSummary } from "@/lib/siteContent";
import { formatPostDate } from "./formatPostDate";

export function BlogList({ initial }: { initial: BlogPostSummary[] | null }) {
    const { data } = useSWR<{ posts: BlogPostSummary[] } | null>(
        "blog-posts",
        () => clientJsonFetcher<{ posts: BlogPostSummary[] }>("/site-content/blog"),
        { fallbackData: initial ? { posts: initial } : undefined, revalidateOnFocus: false },
    );
    const posts = data?.posts ?? null;

    return (
        <SectionFrame id="posts" index="01" label="Latest" title="Recent posts" layout="stacked">
            {posts === null ? (
                <p className="border-t border-[#11224E] py-6 text-sm text-slate-600">Posts are unavailable right now. Please try again shortly.</p>
            ) : posts.length === 0 ? (
                <p className="border-t border-[#11224E] py-6 text-sm text-slate-600">No posts yet - announcements will appear here.</p>
            ) : (
                <ol className="border-t border-[#11224E]">
                    {posts.map((p, i) => (
                        <li key={p.id} className="border-b border-slate-300">
                            <Link href={`/blog/${p.slug}`} className="grid gap-5 py-7 md:grid-cols-12 md:items-center group">
                                <span className="text-xs font-bold tabular-nums text-[#F87B1B] md:col-span-1">{String(i + 1).padStart(2, "0")}</span>
                                <div className="md:col-span-8">
                                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{formatPostDate(p.publishedAt)}</p>
                                    <h3 className="mt-1.5 text-xl font-black tracking-tight text-[#11224E] group-hover:text-[#F87B1B] transition-colors">{p.title}</h3>
                                    {p.excerpt && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">{p.excerpt}</p>}
                                </div>
                                {p.coverUrl && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={p.coverUrl} alt="" loading="lazy" className="hidden h-24 w-full rounded-md border border-slate-300 object-cover md:col-span-3 md:block" />
                                )}
                            </Link>
                        </li>
                    ))}
                </ol>
            )}
        </SectionFrame>
    );
}
