import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent, fetchSeo } from "@/lib/siteContent";
import { PageBlocks } from "@/components/landing/PageBlocks";
import { ContactHero } from "@/components/landing/contact/ContactHero";
import { ContactForm } from "@/components/landing/contact/ContactForm";
import { ContactCampusLife } from "@/components/landing/contact/ContactCampusLife";
import { ContactFAQ } from "@/components/landing/contact/ContactFAQ";
import { ContactFinalCTA } from "@/components/landing/contact/ContactFinalCTA";

export async function generateMetadata() {
    const seo = await fetchSeo("contact");
    return { title: seo.title, description: seo.description };
}

export default async function ContactPage() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <PageBlocks
                    page="contact"
                    blocks={{
                        hero: <ContactHero />,
                        form: <ContactForm />,
                        faq: <ContactFAQ />,
                        "campus-life": <ContactCampusLife />,
                        "final-cta": <ContactFinalCTA />,
                    }}
                />
            </LandingShell>
        </SiteContentProvider>
    );
}
