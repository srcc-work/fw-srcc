"use client";
import { useState } from "react";
import useSWR from "swr";
import { PageShell } from "@/components/PageShell";
import { IconWorldWww, IconDeviceFloppy } from "@tabler/icons-react";
import { Tabs, Text, TextInput, Textarea, NumberInput, Button, Stack, Group } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { SiteContentListEditor, type FieldConfig } from "./components/SiteContentListEditor";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const SOCIAL_PLATFORM_OPTIONS = [
    { value: "facebook", label: "Facebook" },
    { value: "instagram", label: "Instagram" },
    { value: "x", label: "X (Twitter)" },
    { value: "linkedin", label: "LinkedIn" },
    { value: "youtube", label: "YouTube" },
];

// Kept in sync with landing's about/AboutContent.tsx VALUE_ICON_MAP — only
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

function GeneralSettingsTab({ token }: { token: string }) {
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

    if (isLoading) return <Text size="sm" c="dimmed">Loading...</Text>;

    return (
        <Stack gap="md" maw={560}>
            <Text size="sm" fw={700}>About page mission</Text>
            <TextInput label="Badge" value={active.missionBadge || ""} onChange={(e) => setField("missionBadge", e.currentTarget.value)} />
            <TextInput label="Title" value={active.missionTitle || ""} onChange={(e) => setField("missionTitle", e.currentTarget.value)} />
            <Textarea label="Description" autosize minRows={2} value={active.missionDescription || ""} onChange={(e) => setField("missionDescription", e.currentTarget.value)} />

            <Text size="sm" fw={700} mt="md">Contact</Text>
            <TextInput label="Contact email" value={active.contactEmail || ""} onChange={(e) => setField("contactEmail", e.currentTarget.value)} />
            <TextInput label="Response time text" value={active.contactResponseTime || ""} onChange={(e) => setField("contactResponseTime", e.currentTarget.value)} />

            <Text size="sm" fw={700} mt="md">Office / map location</Text>
            <TextInput label="Address" value={active.officeAddress || ""} onChange={(e) => setField("officeAddress", e.currentTarget.value)} />
            <Group grow>
                <NumberInput label="Latitude" decimalScale={6} value={active.officeLat ?? undefined} onChange={(v) => setField("officeLat", v)} />
                <NumberInput label="Longitude" decimalScale={6} value={active.officeLng ?? undefined} onChange={(v) => setField("officeLng", v)} />
            </Group>

            <Group justify="flex-end" mt="sm">
                <Button leftSection={<IconDeviceFloppy size={16} />} loading={saving} onClick={handleSave} color="var(--primary)">
                    Save settings
                </Button>
            </Group>
        </Stack>
    );
}

export default function SiteContentPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";

    return (
        <PageShell title="Site Content" icon={<IconWorldWww size={20} />}>
            <div className="flex-1 p-6 w-full max-w-[900px] mx-auto">
                <Text size="sm" c="dimmed" mb="lg">
                    Everything on the public landing/about/contact pages that isn't static copy —
                    reviews, team, socials, about-page values and commitments, and the contact/map
                    details in the footer — lives here now instead of hardcoded in the site. Changes
                    show up on the live site immediately (it's fetched fresh on every page load).
                </Text>

                <Tabs defaultValue="reviews" color="var(--primary)">
                    <Tabs.List mb="md">
                        <Tabs.Tab value="reviews">Reviews</Tabs.Tab>
                        <Tabs.Tab value="team">Team</Tabs.Tab>
                        <Tabs.Tab value="socials">Socials</Tabs.Tab>
                        <Tabs.Tab value="values">About Values</Tabs.Tab>
                        <Tabs.Tab value="commitments">About Commitments</Tabs.Tab>
                        <Tabs.Tab value="general">General</Tabs.Tab>
                    </Tabs.List>

                    <Tabs.Panel value="reviews">
                        <SiteContentListEditor
                            type="testimonials"
                            fields={TESTIMONIAL_FIELDS}
                            token={token}
                            addLabel="Add review"
                            emptyLabel="No reviews yet - add the first one above."
                            renderTitle={(i) => i.name}
                            renderSubtitle={(i) => i.role}
                        />
                    </Tabs.Panel>

                    <Tabs.Panel value="team">
                        <SiteContentListEditor
                            type="teamMembers"
                            fields={TEAM_FIELDS}
                            token={token}
                            addLabel="Add team member"
                            emptyLabel="No team members yet - add the first one above."
                            renderTitle={(i) => i.name}
                            renderSubtitle={(i) => i.role}
                        />
                    </Tabs.Panel>

                    <Tabs.Panel value="socials">
                        <SiteContentListEditor
                            type="socialLinks"
                            fields={SOCIAL_FIELDS}
                            token={token}
                            addLabel="Add social link"
                            emptyLabel="No social links yet - add the first one above."
                            renderTitle={(i) => i.label}
                            renderSubtitle={(i) => i.href}
                        />
                    </Tabs.Panel>

                    <Tabs.Panel value="values">
                        <SiteContentListEditor
                            type="aboutValues"
                            fields={VALUE_FIELDS}
                            token={token}
                            addLabel="Add value"
                            emptyLabel="No about-page values yet - add the first one above."
                            renderTitle={(i) => i.title}
                            renderSubtitle={(i) => i.description}
                        />
                    </Tabs.Panel>

                    <Tabs.Panel value="commitments">
                        <SiteContentListEditor
                            type="aboutCommitments"
                            fields={COMMITMENT_FIELDS}
                            token={token}
                            addLabel="Add commitment"
                            emptyLabel="No commitments yet - add the first one above."
                            renderTitle={(i) => i.text}
                        />
                    </Tabs.Panel>

                    <Tabs.Panel value="general">
                        <GeneralSettingsTab token={token} />
                    </Tabs.Panel>
                </Tabs>
            </div>
        </PageShell>
    );
}
