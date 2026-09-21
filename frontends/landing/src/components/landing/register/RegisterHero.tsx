import { Section, Container } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";

export function RegisterHero() {
    return (
        <Section tone="navy" id="overview" className="!py-14 md:!py-20">
            <Container>
                <Badge variant="orange" className="mb-4">Admissions open</Badge>
                <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight max-w-3xl">
                    Register for SRCC
                </h1>
                <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                    Register, optionally book a career counselling session, pay the one-time registration fee, then
                    pick your batch. Our admissions team reviews every application before your account goes live.
                </p>
            </Container>
        </Section>
    );
}
