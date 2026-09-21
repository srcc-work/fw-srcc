import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent } from "@/lib/siteContent";
import { ContactHero } from "@/components/landing/contact/ContactHero";
import { ContactForm } from "@/components/landing/contact/ContactForm";
import { ContactCampusLife } from "@/components/landing/contact/ContactCampusLife";
import { ContactFAQ } from "@/components/landing/contact/ContactFAQ";
import { ContactFinalCTA } from "@/components/landing/contact/ContactFinalCTA";

export const metadata = {
    title: "Contact us - SRCC",
    description: "Get in touch with SRCC's admissions counsellors for Achiever and Pace batch enquiries.",
};

export default async function ContactPage() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <ContactHero />
                <ContactForm />
                <ContactCampusLife />
                <ContactFAQ />
                <ContactFinalCTA />
            </LandingShell>
        </SiteContentProvider>
    );
}
