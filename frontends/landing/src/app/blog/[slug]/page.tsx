import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { BlogPostView } from "@/components/landing/blog/BlogPostView";
import { fetchBlogPost, fetchSiteContent } from "@/lib/siteContent";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
    const { slug } = await params;
    const post = await fetchBlogPost(slug);
    if (!post) return { title: "Post not found" };
    return {
        title: post.title,
        description: post.excerpt || undefined,
        openGraph: {
            title: post.title,
            description: post.excerpt || undefined,
            type: "article",
            publishedTime: post.publishedAt,
            images: post.coverUrl ? [post.coverUrl] : undefined,
        },
    };
}

export default async function BlogPostPage({ params }: Params) {
    const { slug } = await params;
    const [content, post] = await Promise.all([fetchSiteContent(), fetchBlogPost(slug)]);
    if (!post) notFound();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <BlogPostView post={post} />
            </LandingShell>
        </SiteContentProvider>
    );
}
