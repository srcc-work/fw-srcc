import LandingShell from "@/components/landing/LandingShell";
import ContactContent from "./ContactContent";
import { getSiteContent } from "@/lib/siteContent";

export default async function ContactPage() {
  const siteContent = await getSiteContent();

  return (
    <LandingShell siteContent={siteContent}>
      <ContactContent
        contactEmail={siteContent?.settings?.contactEmail ?? null}
        contactResponseTime={siteContent?.settings?.contactResponseTime ?? null}
      />
    </LandingShell>
  );
}
