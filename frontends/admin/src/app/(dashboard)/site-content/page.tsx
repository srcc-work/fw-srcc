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
import { SectionsEditor } from "./components/SectionsEditor";
import { LayoutEditor } from "./components/LayoutEditor";
import { ConfigCard } from "./components/ConfigCard";
import { FormBuilderEditor } from "./components/FormBuilderEditor";
import { CatalogueOverridesEditor } from "./components/CatalogueOverridesEditor";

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
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const TEAM_FIELDS: FieldConfig[] = [
    { key: "name", label: "Name", kind: "text", required: true },
    { key: "role", label: "Role / title", kind: "text", required: true },
    { key: "bio", label: "Bio", kind: "textarea" },
    { key: "imageUrl", label: "Photo", kind: "image" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const SOCIAL_FIELDS: FieldConfig[] = [
    { key: "platform", label: "Platform", kind: "select", options: SOCIAL_PLATFORM_OPTIONS, required: true },
    { key: "label", label: "Label", kind: "text", required: true },
    { key: "href", label: "URL", kind: "text", required: true, placeholder: "https://..." },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const VALUE_FIELDS: FieldConfig[] = [
    { key: "icon", label: "Icon", kind: "select", options: ABOUT_ICON_OPTIONS, required: true },
    { key: "title", label: "Title", kind: "text", required: true },
    { key: "description", label: "Description", kind: "textarea", required: true },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const COMMITMENT_FIELDS: FieldConfig[] = [
    { key: "text", label: "Text", kind: "textarea", required: true },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const FAQ_FIELDS: FieldConfig[] = [
    { key: "question", label: "Question", kind: "text", required: true },
    { key: "answer", label: "Answer", kind: "textarea", required: true },
    { key: "category", label: "Category (optional)", kind: "text" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const RESULT_FIELDS: FieldConfig[] = [
    { key: "studentName", label: "Student name", kind: "text", required: true },
    { key: "exam", label: "Exam (e.g. CBSE Class XII)", kind: "text", required: true },
    { key: "score", label: "Score / percentage", kind: "text", required: true, placeholder: "98.4%" },
    { key: "rankLabel", label: "Rank / distinction (optional)", kind: "text", placeholder: "School topper" },
    { key: "year", label: "Year", kind: "number" },
    { key: "imageUrl", label: "Photo", kind: "image" },
    { key: "quote", label: "Quote (optional)", kind: "textarea" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const GALLERY_FIELDS: FieldConfig[] = [
    { key: "imageUrl", label: "Photo", kind: "image", required: true },
    { key: "caption", label: "Caption", kind: "text" },
    { key: "category", label: "Category (e.g. Events, Classrooms)", kind: "text" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const BLOG_FIELDS: FieldConfig[] = [
    { key: "title", label: "Title", kind: "text", required: true },
    { key: "slug", label: "URL slug (blank = from title)", kind: "text", placeholder: "exam-notice-2026" },
    { key: "coverUrl", label: "Cover image", kind: "image" },
    { key: "excerpt", label: "Excerpt (shown in lists and search results)", kind: "textarea" },
    { key: "body", label: "Body (markdown: # headings, - lists, **bold**, [link](https://...))", kind: "textarea", required: true },
    { key: "publishedAt", label: "Publish date", kind: "date" },
    { key: "isPublished", label: "Published", kind: "boolean" },
];

const AD_FIELDS: FieldConfig[] = [
    { key: "title", label: "Title", kind: "text", required: true },
    { key: "description", label: "Text", kind: "textarea" },
    { key: "imageUrl", label: "Image", kind: "image" },
    { key: "linkUrl", label: "Link", kind: "text", placeholder: "https://... or /register" },
    { key: "linkLabel", label: "Button text", kind: "text", placeholder: "Enrol now" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const VIDEO_FIELDS: FieldConfig[] = [
    { key: "title", label: "Title", kind: "text", required: true },
    { key: "videoUrl", label: "YouTube or Vimeo link", kind: "text", required: true, placeholder: "https://www.youtube.com/watch?v=..." },
    { key: "category", label: "Type (e.g. Podcast, Lecture)", kind: "text" },
    { key: "description", label: "Description", kind: "textarea" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

const LINK_FIELDS: FieldConfig[] = [
    { key: "label", label: "Name", kind: "text", required: true },
    { key: "url", label: "Link", kind: "text", required: true, placeholder: "https://..." },
    { key: "description", label: "Description", kind: "text" },
    { key: "sortOrder", label: "Sort order", kind: "number" },
    { key: "isVisible", label: "Visible on site", kind: "boolean" },
];

function ExtraAnswers({ answers }: { answers: Record<string, unknown> | null }) {
    const entries = Object.entries(answers ?? {}).filter(([k]) => !k.startsWith("__"));
    if (entries.length === 0) return null;
    return (
        <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2 text-xs">
            {entries.map(([k, v]) => (
                <div key={k}>
                    <dt style={{ color: "var(--text-muted)" }}>{k}</dt>
                    <dd className="font-medium" style={{ color: "var(--text-primary)" }}>{Array.isArray(v) ? v.join(", ") : String(v)}</dd>
                </div>
            ))}
        </dl>
    );
}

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
                        <ExtraAnswers answers={s.extraAnswers} />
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
    const { data, isLoading, mutate } = useSWR(token ? ["/admin/site-content/all", token] : null, swrFetcher);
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

const SEO_PAGES = [
    { key: "home", label: "Home" },
    { key: "about", label: "About" },
    { key: "team", label: "Team" },
    { key: "contact", label: "Contact" },
    { key: "apply-to-teach", label: "Apply to teach" },
    { key: "register", label: "Register" },
    { key: "courses", label: "Classes" },
    { key: "results", label: "Results" },
    { key: "gallery", label: "Gallery" },
    { key: "blog", label: "Blog" },
];

function FormsTab({ token }: { token: string }) {
    return (
        <div className="flex flex-col gap-4 max-w-[760px]">
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                Each form has a field builder (add, remove, reorder, required, choices), a notification list and a confirmation email. Page wording sits in the card under each builder.
            </p>
            <FormBuilderEditor token={token} formKey="contact" title="Contact enquiry - fields" description="Built-in fields keep working with the admin inbox; extra questions appear on each enquiry." />
            <ConfigCard token={token} page="forms" sectionKey="contact" title="Contact enquiry - wording" description="Headings, side panel details and the success message." />
            <FormBuilderEditor token={token} formKey="apply" title="Teacher application - fields" />
            <ConfigCard token={token} page="forms" sectionKey="apply" title="Teacher application - wording" description="Headings and the process steps shown beside the form." />
            <ConfigCard token={token} page="apply" sectionKey="hero" title="Apply to teach - page heading" />
            <FormBuilderEditor token={token} formKey="register" title="Student registration - details step fields" />
            <ConfigCard token={token} page="forms" sectionKey="register" title="Student registration - wording" description="Heading and subtitle of each step." />
            <ConfigCard token={token} page="register" sectionKey="hero" title="Register - page heading" />
            <ConfigCard token={token} page="forms" sectionKey="counselling" title="Faculty page callback form" description="Target-batch choices and confirmation copy." labels={{ batchOptions: "Target batch - choices", value: "Stored value", label: "Shown as" }} />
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
    { value: "sections", label: "Page Copy" },
    { value: "layout", label: "Layout" },
    { value: "forms", label: "Forms" },
    { value: "nav", label: "Navigation & Footer" },
    { value: "courses", label: "Classes page" },
    { value: "results", label: "Results" },
    { value: "gallery", label: "Gallery" },
    { value: "blog", label: "Blog" },
    { value: "ads", label: "Ads" },
    { value: "videos", label: "Videos & podcasts" },
    { value: "links", label: "Useful links" },
    { value: "seo", label: "SEO" },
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

                {tab === "ads" && (
                    <SiteContentListEditor type="ads" fields={AD_FIELDS} token={token} addLabel="Add ad" emptyLabel="No ads yet. The ads section stays hidden until you add one." renderTitle={(i) => i.title} renderSubtitle={(i) => i.linkUrl || ""} imageShape="square" />
                )}
                {tab === "videos" && (
                    <SiteContentListEditor type="videos" fields={VIDEO_FIELDS} token={token} addLabel="Add video" emptyLabel="No videos yet. Add a YouTube or Vimeo link." renderTitle={(i) => i.title} renderSubtitle={(i) => i.category || i.videoUrl} />
                )}
                {tab === "links" && (
                    <SiteContentListEditor type="links" fields={LINK_FIELDS} token={token} addLabel="Add link" emptyLabel="No links yet. Add partner sites, class pages or resources." renderTitle={(i) => i.label} renderSubtitle={(i) => i.url} />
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

                {tab === "courses" && (
                    <div className="flex flex-col gap-4 max-w-[760px]">
                        <ConfigCard token={token} page="courses" sectionKey="hero" title="Classes - page heading" />
                        <CatalogueOverridesEditor token={token} />
                    </div>
                )}

                {tab === "results" && (
                    <div className="flex flex-col gap-4">
                        <ConfigCard token={token} page="results" sectionKey="hero" title="Results - page heading" />
                        <SiteContentListEditor type="results" fields={RESULT_FIELDS} token={token} addLabel="Add result" emptyLabel="No results yet - add the first one above." renderTitle={(i) => i.studentName} renderSubtitle={(i) => `${i.exam} - ${i.score}`} />
                    </div>
                )}

                {tab === "gallery" && (
                    <div className="flex flex-col gap-4">
                        <ConfigCard token={token} page="gallery" sectionKey="hero" title="Gallery - page heading" />
                        <SiteContentListEditor type="gallery" imageShape="square" fields={GALLERY_FIELDS} token={token} addLabel="Add photo" emptyLabel="No photos yet - add the first one above." renderTitle={(i) => i.caption || "Untitled photo"} renderSubtitle={(i) => i.category || ""} />
                    </div>
                )}

                {tab === "blog" && (
                    <div className="flex flex-col gap-4">
                        <ConfigCard token={token} page="blog" sectionKey="hero" title="Blog - page heading" />
                        <SiteContentListEditor type="blogPosts" imageShape="square" fields={BLOG_FIELDS} token={token} addLabel="Add post" emptyLabel="No posts yet - add the first one above." renderTitle={(i) => i.title} renderSubtitle={(i) => `${i.isPublished ? "Published" : "Draft"} - /blog/${i.slug}`} />
                    </div>
                )}

                {tab === "sections" && <SectionsEditor token={token} />}

                {tab === "layout" && <LayoutEditor token={token} />}

                {tab === "forms" && <FormsTab token={token} />}

                {tab === "nav" && (
                    <div className="flex flex-col gap-4 max-w-[760px]">
                        <ConfigCard token={token} page="global" sectionKey="nav" title="Top navigation" description="Brand name, tagline, links (label + address) and the two buttons on the right." labels={{ href: "Link address", registerHref: "Register button address" }} />
                        <ConfigCard token={token} page="global" sectionKey="footer" title="Footer" description="Call-to-action band, link columns (add, remove, reorder), contact block and copyright line." labels={{ href: "Link address", ctaEyebrow: "CTA small heading", ctaTitle: "CTA headline" }} />
                    </div>
                )}

                {tab === "seo" && (
                    <div className="flex flex-col gap-4 max-w-[760px]">
                        {SEO_PAGES.map((p) => (
                            <ConfigCard key={p.key} token={token} page="seo" sectionKey={p.key} title={`${p.label} page`} description="Browser tab title and search-result description." labels={{ title: "Page title", description: "Meta description" }} />
                        ))}
                    </div>
                )}

                {tab === "enquiries" && <ContactSubmissionsTab token={token} />}

                {tab === "general" && <GeneralSettingsTab token={token} />}
            </div>
        </div>
    );
}
