import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent, fetchSeo } from "@/lib/siteContent";
import { PageBlocks } from "@/components/landing/PageBlocks";
import Hero from "@/components/landing/Hero";
import StatsStrip from "@/components/landing/StatsStrip";
import FeaturesSection from "@/components/landing/FeaturesSection";
import ProgramsSection from "@/components/landing/ProgramsSection";
import PersonasSection from "@/components/landing/PersonasSection";
import TestimonialSection from "@/components/landing/TestimonialSection";
import FAQSection from "@/components/landing/FAQSection";
import { AdsSection, LinksSection, VideosSection } from "@/components/landing/MediaSections";
import CTASection from "@/components/landing/CTASection";

export async function generateMetadata() {
    const seo = await fetchSeo("home");
    return { title: { absolute: seo.title }, description: seo.description };
}

export default async function HomePage() {
  const content = await fetchSiteContent();
  return (
    <SiteContentProvider initialData={content}>
      <LandingShell>
          <PageBlocks
              page="home"
              blocks={{
                  hero: <Hero />,
                  programs: <ProgramsSection />,
                  features: <FeaturesSection />,
                  stats: <StatsStrip />,
                  testimonials: <TestimonialSection />,
                  personas: <PersonasSection />,
                  videos: <VideosSection />,
                  ads: <AdsSection />,
                  links: <LinksSection />,
                  faq: <FAQSection />,
                  cta: <CTASection />,
              }}
          />
      </LandingShell>
    </SiteContentProvider>
  );
}
