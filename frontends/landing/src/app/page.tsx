import LandingShell from "@/components/landing/LandingShell";
import Hero from "@/components/landing/Hero";
import StatsStrip from "@/components/landing/StatsStrip";
import BatchSizesSection from "@/components/landing/BatchSizesSection";
import BookNowPerks from "@/components/landing/BookNowPerks";
import FeaturesSection from "@/components/landing/FeaturesSection";
import SubjectsCarousel from "@/components/landing/SubjectsCarousel";
import HowItWorksSection from "@/components/landing/HowItWorksSection";
import TestimonialsSection from "@/components/landing/TestimonialsSection";
import ComparisonSection from "@/components/landing/ComparisonSection";
import FAQSection from "@/components/landing/FAQSection";
import CTASection from "@/components/landing/CTASection";
import { getSiteContent } from "@/lib/siteContent";

export default async function HomePage() {
  const siteContent = await getSiteContent();

  return (
    <LandingShell siteContent={siteContent}>
      <div id="hero">
        <Hero />
      </div>
      <div id="stats">
        <StatsStrip />
      </div>
      <div id="batch-sizes">
        <BatchSizesSection />
      </div>
      <div id="book-now-perks">
        <BookNowPerks />
      </div>
      <div id="features">
        <FeaturesSection />
      </div>
      <div id="subjects">
        <SubjectsCarousel />
      </div>
      <div id="how-it-works">
        <HowItWorksSection />
      </div>
      <div id="testimonials">
        <TestimonialsSection testimonials={siteContent?.testimonials ?? []} />
      </div>
      <div id="comparison">
        <ComparisonSection />
      </div>
      <div id="faq">
        <FAQSection />
      </div>
      <div id="cta">
        <CTASection />
      </div>
    </LandingShell>
  );
}
