import { Container } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";

export function PageHero({
    eyebrow,
    title,
    subtitle,
}: {
    eyebrow: string;
    title: string;
    subtitle: string;
}) {
    return (
        <div className="bg-[#11224E]">
            <Container className="pt-28 pb-14 md:pt-36 md:pb-20 text-center">
                <Badge variant="orange">{eyebrow}</Badge>
                <h1 className="mt-5 text-3xl sm:text-4xl md:text-5xl font-extrabold text-white leading-tight tracking-tight max-w-2xl mx-auto">
                    {title}
                </h1>
                <p className="mt-5 text-slate-300 text-base md:text-lg max-w-xl mx-auto leading-relaxed">
                    {subtitle}
                </p>
            </Container>
        </div>
    );
}
