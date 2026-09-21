import { Section, Container } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";

export function ApplyHero() {
    return (
        <Section tone="navy" id="overview" className="!py-14 md:!py-20">
            <Container>
                <Badge variant="orange" className="mb-4">Academic hiring 2026-27</Badge>
                <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight max-w-3xl">
                    Apply to teach at SRCC
                </h1>
                <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                    Tell us about your Commerce teaching background - our academic council reviews every
                    application and reaches out directly to shortlisted candidates.
                </p>
            </Container>
        </Section>
    );
}
