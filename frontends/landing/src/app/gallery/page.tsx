import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { ConfigMasthead } from "@/components/landing/ConfigMasthead";
import { fetchSiteContent, fetchSeo } from "@/lib/siteContent";
import { DEFAULT_GALLERY_HERO } from "@/lib/pageConfig";
import { GalleryGrid } from "@/components/landing/gallery/GalleryGrid";

export async function generateMetadata() {
    const seo = await fetchSeo("gallery");
    return { title: seo.title, description: seo.description };
}

export default async function Page() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <ConfigMasthead page="gallery" fallback={DEFAULT_GALLERY_HERO} />
                <GalleryGrid />
            </LandingShell>
        </SiteContentProvider>
    );
}
