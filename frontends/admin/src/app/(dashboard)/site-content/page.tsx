"use client";
import { useState } from "react";
import useSWR from "swr";
import { Globe2, Check } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { TextInput, Textarea, NumberInput, Tabs } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { SiteContentListEditor, type FieldConfig } from "./components/SiteContentListEditor";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const SOCIAL_PLATFORM_OPTIONS = [
    { value: "facebook", label: "Facebook" },
    { value: "instagram", label: "Instagram" },
    { value: "x", label: "X (Twitter)" },
    { value: "linkedin", label: "LinkedIn" },
    { value: "youtube", label: "YouTube" },
];

// Kept in sync with landing's about/AboutContent.tsx VALUE_ICON_MAP - only
// icons registered there will actually render on the site.
const ABOUT_ICON_OPTIONS = [
    { value: "IconUsersGroup", label: "Users Group" },
    { value: "IconVideo", label: "Video" },
    { value: "IconReceipt2", label: "Receipt" },
    { value: "IconShieldCheck", label: "Shield Check" },
];

const TESTIMONIAL_FIELDS: FieldConfig[] = [
    { key: "quote", label: "Quote", kind: "textarea", required: true },
    { key: "name", label: "Name", kind: "text", required: true },
    { key: "role", label: "Role (e.g. \"Parent, Grade 8\")", kind: "text", required: true },
    { key: "rating", label: "Rating (1-5)", kind: "number" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
];

const TEAM_FIELDS: FieldConfig[] = [
    { key: "name", label: "Name", kind: "text", required: true },
    { key: "role", label: "Role / title", kind: "text", required: true },
    { key: "bio", label: "Bio", kind: "textarea" },
    { key: "imageUrl", label: "Photo", kind: "image" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
];

const SOCIAL_FIELDS: FieldConfig[] = [
    { key: "platform", label: "Platform", kind: "select", options: SOCIAL_PLATFORM_OPTIONS, required: true },
    { key: "label", label: "Label", kind: "text", required: true },
    { key: "href", label: "URL", kind: "text", required: true, placeholder: "https://..." },
    { key: "sortOrder", label: "Sort order", kind: "number" },
];

const VALUE_FIELDS: FieldConfig[] = [
    { key: "icon", label: "Icon", kind: "select", options: ABOUT_ICON_OPTIONS, required: true },
    { key: "title", label: "Title", kind: "text", required: true },
    { key: "description", label: "Description", kind: "textarea", required: true },
    { key: "sortOrder", label: "Sort order", kind: "number" },
];

const COMMITMENT_FIELDS: FieldConfig[] = [
    { key: "text", label: "Text", kind: "textarea", required: true },
    { key: "sortOrder", label: "Sort order", kind: "number" },
];

const FAQ_FIELDS: FieldConfig[] = [
    { key: "question", label: "Question", kind: "text", required: true },
    { key: "answer", label: "Answer", kind: "textarea", required: true },
    { key: "category", label: "Category (optional)", kind: "text" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const SECTION_PAGE_OPTIONS = [
    { value: "home", label: "Home" },
    { value: "about", label: "About" },
    { value: "team", label: "Team" },
    { value: "contact", label: "Contact" },
];

const SECTION_FIELDS: FieldConfig[] = [
    { key: "page", label: "Page", kind: "select", options: SECTION_PAGE_OPTIONS, required: true },
    { key: "sectionKey", label: "Section key", kind: "text", required: true, placeholder: "e.g. hero, stats-strip" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "payload", label: "Payload (JSON)", kind: "json", required: true },
];

function ContactSubmissionsTab({ token }: { token: string }) {
    const notifications = useNotifications();
    const { data, isLoading, mutate } = useSWR(token ? ["/admin/contact-submissions", token] : null, swrFetcher);
    const submissions: any[] = data?.submissions || [];

    const markRead = async (id: string) => {
        try {
            await apiFetch(`/admin/contact-submissions/${id}/read`, token, { method: "PATCH" });
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        }
    };

    if (isLoading) return <p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading...</p>;

    if (submissions.length === 0) {
        return <p className="text-sm text-center py-6" style={{ color: "var(--text-muted)" }}>No enquiries yet.</p>;
    }

    return (
        <div className="flex flex-col gap-2">
            {submissions.map((s) => (
                <div
                    key={s.id}
                    className="rounded-xl border p-4 flex items-start justify-between gap-4"
                    style={{ borderColor: "var(--border)", backgroundColor: s.status === "NEW" ? "var(--surface)" : "transparent" }}
                >
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{s.name}</p>
                            {s.status === "NEW" && (
                                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#F87B1B] text-white">New</span>
                            )}
                        </div>
                        <p className="text-xs" style={{ color: "var(--text-muted)" }}>{s.email}{s.phone ? ` · ${s.phone}` : ""}</p>
                        {s.subject && <p className="text-xs font-medium mt-1" style={{ color: "var(--text-primary)" }}>{s.subject}</p>}
                        <p className="text-sm mt-1.5 whitespace-pre-wrap" style={{ color: "var(--text-primary)" }}>{s.message}</p>
                        <p className="text-[11px] mt-1.5" style={{ color: "var(--text-muted)" }}>{new Date(s.createdAt).toLocaleString()}</p>
                    </div>
                    {s.status === "NEW" && (
                        <Button size="sm" variant="outline" onClick={() => markRead(s.id)}>Mark read</Button>
                    )}
                </div>
            ))}
        </div>
    );
}

function GeneralSettingsTab({ token }: { token: string }) {
    const notifications = useNotifications();
    const { data, isLoading, mutate } = useSWR(token ? ["/site-content", token] : null, swrFetcher);
    const settings = data?.settings;
    const [form, setForm] = useState<Record<string, any> | null>(null);
    const [saving, setSaving] = useState(false);

    const active = form ?? settings ?? {};
    const setField = (key: string, value: any) => setForm({ ...active, [key]: value });

    const handleSave = async () => {
        setSaving(true);
        try {
            await apiFetch("/admin/site-content/settings", token, {
                method: "PATCH",
                body: JSON.stringify({
                    missionBadge: active.missionBadge || null,
                    missionTitle: active.missionTitle || null,
                    missionDescription: active.missionDescription || null,
                    contactEmail: active.contactEmail || null,
                    contactResponseTime: active.contactResponseTime || null,
                    officeAddress: active.officeAddress || null,
                    officeLat: active.officeLat ?? null,
                    officeLng: active.officeLng ?? null,
                }),
            });
            notifications.show({ title: "Saved", message: "Site settings updated.", color: "teal" });
            setForm(null);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    if (isLoading) return <p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading...</p>;

    return (
        <div className="flex flex-col gap-4 max-w-[560px]">
            <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>About page mission</p>
            <TextInput label="Badge" value={active.missionBadge || ""} onChange={(v) => setField("missionBadge", v)} />
            <TextInput label="Title" value={active.missionTitle || ""} onChange={(v) => setField("missionTitle", v)} />
            <Textarea label="Description" minRows={2} value={active.missionDescription || ""} onChange={(v) => setField("missionDescription", v)} />

            <p className="text-sm font-bold mt-2" style={{ color: "var(--text-primary)" }}>Contact</p>
            <TextInput label="Contact email" value={active.contactEmail || ""} onChange={(v) => setField("contactEmail", v)} />
            <TextInput label="Response time text" value={active.contactResponseTime || ""} onChange={(v) => setField("contactResponseTime", v)} />

            <p className="text-sm font-bold mt-2" style={{ color: "var(--text-primary)" }}>Office / map location</p>
            <TextInput label="Address" value={active.officeAddress || ""} onChange={(v) => setField("officeAddress", v)} />
            <div className="grid grid-cols-2 gap-3">
                <NumberInput label="Latitude" value={active.officeLat ?? ""} onChange={(v) => setField("officeLat", v)} />
                <NumberInput label="Longitude" value={active.officeLng ?? ""} onChange={(v) => setField("officeLng", v)} />
            </div>

            <div className="flex items-center justify-end mt-2">
                <Button loading={saving} onClick={handleSave} color={colors.primary}>
                    <Check size={16} className="mr-1" />
                    Save settings
                </Button>
            </div>
        </div>
    );
}

const TABS = [
    { value: "reviews", label: "Reviews" },
    { value: "team", label: "Team" },
    { value: "socials", label: "Socials" },
    { value: "values", label: "About Values" },
    { value: "commitments", label: "About Commitments" },
    { value: "faqs", label: "FAQs" },
    { value: "sections", label: "Page Sections" },
    { value: "enquiries", label: "Enquiries" },
    { value: "general", label: "General" },
];

export default function SiteContentPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const [tab, setTab] = useState("reviews");

    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full max-w-[1200px] mx-auto">
                <p className="text-sm mb-5" style={{ color: "var(--text-muted)" }}>
                    Everything on the public landing/about/contact pages that isn't static copy -
                    reviews, team, socials, about-page values and commitments, and the contact/map
                    details in the footer - lives here now instead of hardcoded in the site. Changes
                    show up on the live site immediately (it's fetched fresh on every page load).
                </p>

                <Tabs value={tab} onChange={setTab} items={TABS} className="mb-4" />

                {tab === "reviews" && (
                    <SiteContentListEditor
                        type="testimonials"
                        fields={TESTIMONIAL_FIELDS}
                        token={token}
                        addLabel="Add review"
                        emptyLabel="No reviews yet - add the first one above."
                        renderTitle={(i) => i.name}
                        renderSubtitle={(i) => i.role}
                    />
                )}

                {tab === "team" && (
                    <SiteContentListEditor
                        type="teamMembers"
                        fields={TEAM_FIELDS}
                        token={token}
                        addLabel="Add team member"
                        emptyLabel="No team members yet - add the first one above."
                        renderTitle={(i) => i.name}
                        renderSubtitle={(i) => i.role}
                    />
                )}

                {tab === "socials" && (
                    <SiteContentListEditor
                        type="socialLinks"
                        fields={SOCIAL_FIELDS}
                        token={token}
                        addLabel="Add social link"
                        emptyLabel="No social links yet - add the first one above."
                        renderTitle={(i) => i.label}
                        renderSubtitle={(i) => i.href}
                    />
                )}

                {tab === "values" && (
                    <SiteContentListEditor
                        type="aboutValues"
                        fields={VALUE_FIELDS}
                        token={token}
                        addLabel="Add value"
                        emptyLabel="No about-page values yet - add the first one above."
                        renderTitle={(i) => i.title}
                        renderSubtitle={(i) => i.description}
                    />
                )}

                {tab === "commitments" && (
                    <SiteContentListEditor
                        type="aboutCommitments"
                        fields={COMMITMENT_FIELDS}
                        token={token}
                        addLabel="Add commitment"
                        emptyLabel="No commitments yet - add the first one above."
                        renderTitle={(i) => i.text}
                    />
                )}

                {tab === "faqs" && (
                    <SiteContentListEditor
                        type="faqs"
                        fields={FAQ_FIELDS}
                        token={token}
                        addLabel="Add FAQ"
                        emptyLabel="No FAQs yet - add the first one above."
                        renderTitle={(i) => i.question}
                        renderSubtitle={(i) => i.category || ""}
                    />
                )}

                {tab === "sections" && (
                    <SiteContentListEditor
                        type="landingSections"
                        fields={SECTION_FIELDS}
                        token={token}
                        addLabel="Add section"
                        emptyLabel="No generic sections yet - add one above."
                        renderTitle={(i) => `${i.page} / ${i.sectionKey}`}
                        renderSubtitle={(i) => `sort ${i.sortOrder}${i.isVisible === false ? " · hidden" : ""}`}
                    />
                )}

                {tab === "enquiries" && <ContactSubmissionsTab token={token} />}

                {tab === "general" && <GeneralSettingsTab token={token} />}
            </div>
        </div>
    );
}
