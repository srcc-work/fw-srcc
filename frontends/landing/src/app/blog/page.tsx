import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { ConfigMasthead } from "@/components/landing/ConfigMasthead";
import { fetchSiteContent, fetchSeo, fetchBlogPosts } from "@/lib/siteContent";
import { DEFAULT_BLOG_HERO } from "@/lib/pageConfig";
import { BlogList } from "@/components/landing/blog/BlogList";

export async function generateMetadata() {
    const seo = await fetchSeo("blog");
    return { title: seo.title, description: seo.description };
}

export default async function Page() {
    const [content, posts] = await Promise.all([fetchSiteContent(), fetchBlogPosts()]);
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <ConfigMasthead page="blog" fallback={DEFAULT_BLOG_HERO} />
                <BlogList initial={posts} />
            </LandingShell>
        </SiteContentProvider>
    );
}
