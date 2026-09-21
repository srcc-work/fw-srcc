import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent } from "@/lib/siteContent";
import { LegalPage } from "@/components/landing/legal/LegalPage";

export const metadata = {
    title: "Privacy Policy - SRCC",
    description: "How SRCC collects, uses, and protects your personal information.",
};

export default async function PrivacyPage() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <LegalPage
                    title="Privacy Policy"
                    updated="September 21, 2026"
                    intro="This policy explains what personal information SRCC collects when you enquire about or enrol in our programs, how we use it, and the choices you have."
                    sections={[
                        {
                            heading: "Information we collect",
                            body: (
                                <ul>
                                    <li>Contact details you submit through enquiry, registration, or counselling-booking forms (name, email, phone number).</li>
                                    <li>Academic details relevant to enrolment (grade, prior board, subject preferences).</li>
                                    <li>Account credentials and session data for the student/faculty/admin portal.</li>
                                    <li>Payment and billing details processed through our payment gateway for fee collection - card/UPI details are handled directly by the gateway, never stored on our servers.</li>
                                    <li>Usage data from live classes and recordings (attendance, participation, submitted work) for academic tracking.</li>
                                </ul>
                            ),
                        },
                        {
                            heading: "How we use your information",
                            body: (
                                <ul>
                                    <li>To respond to enquiries and manage the enrolment/counselling process.</li>
                                    <li>To operate your portal account: classes, attendance, assessments, fees, and certificates.</li>
                                    <li>To send account, batch, and payment notifications by email, in-app, or SMS.</li>
                                    <li>To improve our teaching program based on aggregated, anonymised performance data.</li>
                                </ul>
                            ),
                        },
                        {
                            heading: "How we share your information",
                            body: (
                                <p>
                                    We do not sell personal information. We share it only with service providers who
                                    help us operate the platform (payment processing, video conferencing, cloud
                                    storage, email delivery), each bound to use it solely to provide that service, or
                                    when required by law.
                                </p>
                            ),
                        },
                        {
                            heading: "Data retention",
                            body: (
                                <p>
                                    We retain enrolment, academic, and payment records for as long as your account is
                                    active and for a reasonable period afterward to meet academic-record and
                                    financial-compliance obligations. You may request deletion of non-essential data
                                    at any time.
                                </p>
                            ),
                        },
                        {
                            heading: "Your choices",
                            body: (
                                <p>
                                    You can review and update your profile information from your portal account at
                                    any time, and can request a copy or deletion of your data by contacting our
                                    admissions desk.
                                </p>
                            ),
                        },
                        {
                            heading: "Contact us",
                            body: (
                                <p>
                                    Questions about this policy can be sent through our{" "}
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
