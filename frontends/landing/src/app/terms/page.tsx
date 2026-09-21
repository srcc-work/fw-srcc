import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent } from "@/lib/siteContent";
import { LegalPage } from "@/components/landing/legal/LegalPage";

export const metadata = {
    title: "Terms of Service - SRCC",
    description: "The terms that govern use of SRCC's website and student/faculty portal.",
};

export default async function TermsPage() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <LegalPage
                    title="Terms of Service"
                    updated="September 21, 2026"
                    intro="These terms govern your use of the SRCC website and the student, faculty, and admin portal. By creating an account or enrolling in a batch, you agree to them."
                    sections={[
                        {
                            heading: "Accounts",
                            body: (
                                <p>
                                    You are responsible for keeping your portal login credentials confidential and
                                    for all activity under your account. Notify us immediately if you suspect
                                    unauthorised access.
                                </p>
                            ),
                        },
                        {
                            heading: "Enrolment and fees",
                            body: (
                                <p>
                                    Batch enrolment is confirmed only after admin approval and successful fee
                                    payment. Fees are billed per cohort (per batch), cover the full subject set for
                                    that batch, and are payable through our online gateway or as arranged with our
                                    admissions desk.
                                </p>
                            ),
                        },
                        {
                            heading: "Classes and recordings",
                            body: (
                                <p>
                                    Live classes are conducted over video and may be recorded for enrolled students'
                                    later reference. Recordings, course material, and assessment content are for the
                                    personal academic use of enrolled students only and may not be redistributed.
                                </p>
                            ),
                        },
                        {
                            heading: "Conduct",
                            body: (
                                <p>
                                    Students and faculty are expected to behave respectfully in live classes, chat,
                                    and the doubt-resolution system. We reserve the right to suspend access to a
                                    batch's classes for conduct that disrupts learning for others.
                                </p>
                            ),
                        },
                        {
                            heading: "Changes to these terms",
                            body: (
                                <p>
                                    We may update these terms from time to time. Continued use of the portal after an
                                    update constitutes acceptance of the revised terms.
                                </p>
                            ),
                        },
                        {
                            heading: "Contact us",
                            body: (
                                <p>
                                    Questions about these terms can be sent through our{" "}
                                    <a href="/contact" className="font-semibold text-[#F87B1B] hover:underline">
                                        contact page
                                    </a>
                                    .
                                </p>
                            ),
                        },
                    ]}
                />
            </LandingShell>
        </SiteContentProvider>
    );
}
