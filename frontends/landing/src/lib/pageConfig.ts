// Admin-editable page config: form field copy + option lists, global nav/footer,
// per-page SEO and per-page block layout. Stored as `landingSections` rows:
//   page "forms"  -> contact | apply | register | counselling
//   page "global" -> nav | footer
//   page "seo"    -> home | about | team | contact | apply-to-teach | register
//   page "layout" -> <page name>  ({ order, hidden })
//
// Unlike content sections these are CONFIG, not visibility-gated: a missing row
// means "use the defaults below", never "hidden". This file is also imported by
// `services/scripts/seedLandingConfig.ts`, so it must stay dependency-free
// (no `@/` aliases, no React) - defaults live in exactly one place.

import { STATE_OPTIONS } from "./indianStates";

export interface Option {
    value: string;
    label: string;
}

export interface LinkItem {
    label: string;
    href: string;
    /** Admin show/hide; absent = shown. */
    visible?: boolean;
}

export interface ContactFormConfig {
    eyebrow: string;
    title: string;
    intro: string;
    address: string;
    directLine: string;
    visitingHours: string;
    submitLabel: string;
    successTitle: string;
    successMessage: string;
}

export interface ApplyFormConfig {
    eyebrow: string;
    title: string;
    intro: string;
    steps: string[];
    submitLabel: string;
    successMessage: string;
}

export interface RegisterFormConfig {
    detailsTitle: string;
    detailsSubtitle: string;
    submitLabel: string;
    counsellingTitle: string;
    counsellingSubtitle: string;
    cohortTitle: string;
    cohortSubtitle: string;
}

export interface CounsellingFormConfig {
    formTitle: string;
    batchLabel: string;
    batchOptions: Option[];
    submitLabel: string;
    successMessage: string;
    privacyNote: string;
}

export interface NavConfig {
    brandName: string;
    tagline: string;
    links: LinkItem[];
    loginLabel: string;
    registerLabel: string;
    registerHref: string;
}

export interface FooterColumn {
    title: string;
    links: LinkItem[];
}

export interface FooterConfig {
    ctaEyebrow: string;
    ctaTitle: string;
    primaryLabel: string;
    primaryHref: string;
    secondaryLabel: string;
    secondaryHref: string;
    columns: FooterColumn[];
    reachTitle: string;
    phone: string;
    email: string;
    address: string;
    copyright: string;
}

export type FormFieldType = "text" | "email" | "tel" | "number" | "textarea" | "select" | "multiselect" | "checkbox" | "date" | "file";

/** One field of a public form. `core` fields map to real DB columns and are
 * always sent under their own key; non-core (admin-added) fields are stored in
 * the submission's `extraAnswers` JSON. `locked` = backend hard-requires it, so
 * the admin builder can't remove/disable/un-require it. */
export interface FormFieldDef {
    key: string;
    type: FormFieldType;
    label: string;
    placeholder?: string;
    help?: string;
    required: boolean;
    enabled: boolean;
    core?: boolean;
    locked?: boolean;
    half?: boolean;
    options?: Option[];
}

export interface FormDefConfig {
    fields: FormFieldDef[];
    consentText: string;
    consentRequired: boolean;
    /** Emails notified on every submission. */
    recipients: string[];
    autoReply: { enabled: boolean; subject: string; body: string };
}

export interface MastheadConfig {
    path: string;
    title: string;
    lede: string;
}

export interface SeoConfig {
    title: string;
    description: string;
}

export interface LayoutConfig {
    order: string[];
    hidden: string[];
}

const BATCHES: Option[] = [
    { value: "achiever-xi", label: "Achiever XI" },
    { value: "achiever-xii", label: "Achiever XII" },
    { value: "pace-xi", label: "Pace XI" },
    { value: "pace-xii", label: "Pace XII" },
];

export const DEFAULT_CONTACT_FORM: ContactFormConfig = {
    eyebrow: "Enquiry",
    title: "Send an academic enquiry",
    intro: "Routed directly to an admissions counsellor - enrollment itself always goes through admin review, this form just starts the conversation.",
    address: "University Enclave, North Campus Hub, New Delhi 110007",
    directLine: "+91 11 4920 7722",
    visitingHours: "Mon-Sat: 8:00 AM - 8:00 PM IST",
    submitLabel: "Submit enquiry",
    successTitle: "Enquiry received",
    successMessage: "Thanks - we've received your enquiry and will reach out within 2 hours.",
};

export const DEFAULT_APPLY_FORM: ApplyFormConfig = {
    eyebrow: "Application",
    title: "Faculty application",
    intro: "Shortlisted candidates get an invite link to set up their own teacher portal account.",
    steps: [
        "Submit the form and resume",
        "Academic council reviews",
        "Shortlisted: invite link by email",
        "Set your password, start teaching",
    ],
    submitLabel: "Submit application",
    successMessage: "Thanks - your application has been received. Our academic council will reach out if shortlisted.",
};

export const DEFAULT_REGISTER_FORM: RegisterFormConfig = {
    detailsTitle: "Your details",
    detailsSubtitle: "Start with the basics. You will choose your class later.",
    submitLabel: "Continue",
    counsellingTitle: "Career counselling",
    counsellingSubtitle: "Optional - book a session with our academic counsellors, or skip ahead to registration.",
    cohortTitle: "Choose your class",
    cohortSubtitle: "Our team places you in a batch of this class after checking your application.",
};

export const DEFAULT_COUNSELLING_FORM: CounsellingFormConfig = {
    formTitle: "Request a callback",
    batchLabel: "Target batch",
    batchOptions: BATCHES,
    submitLabel: "Schedule diagnostic audit",
    successMessage: "Request received - a subject chair will call you to confirm a slot.",
    privacyNote: "Strict privacy guarantee. No third-party marketing calls.",
};

const NO_REPLY: FormDefConfig["autoReply"] = { enabled: false, subject: "", body: "" };

export const DEFAULT_CONTACT_DEF: FormDefConfig = {
    consentText: "",
    consentRequired: false,
    recipients: [],
    autoReply: {
        enabled: true,
        subject: "We received your enquiry",
        body: "Hi {{name}},\n\nThanks for getting in touch. Our admissions team has received your enquiry and will reach out shortly.\n\nRegards,\nSRCC admissions",
    },
    fields: [
        { key: "name", type: "text", label: "Student / parent name", placeholder: "Rohan Sharma", required: true, enabled: true, core: true, locked: true, half: true },
        { key: "email", type: "email", label: "Email address", placeholder: "rohan@example.com", required: true, enabled: true, core: true, locked: true, half: true },
        { key: "phone", type: "tel", label: "Mobile / WhatsApp number", placeholder: "98765 43210", help: "We'll send an SMS confirmation right after you submit.", required: true, enabled: true, core: true },
        {
            key: "subject", type: "select", label: "Interested in", placeholder: "Select a batch", required: false, enabled: true, core: true,
            options: [...BATCHES, { value: "faculty", label: "Faculty & career opportunities" }],
        },
        { key: "message", type: "textarea", label: "Anything specific we should know?", placeholder: "Current school board, recent test scores, target batch - anything that helps a counsellor prepare.", required: true, enabled: true, core: true, locked: true },
    ],
};

export const DEFAULT_APPLY_DEF: FormDefConfig = {
    consentText: "",
    consentRequired: false,
    recipients: [],
    autoReply: NO_REPLY,
    fields: [
        { key: "fullName", type: "text", label: "Full name", placeholder: "Anjali Mehra", required: true, enabled: true, core: true, locked: true, half: true },
        { key: "email", type: "email", label: "Email address", placeholder: "anjali@example.com", required: true, enabled: true, core: true, locked: true, half: true },
        { key: "phone", type: "tel", label: "Mobile number", placeholder: "98765 43210", required: false, enabled: true, core: true },
        { key: "state", type: "select", label: "State / UT", placeholder: "Select your state (optional)", required: false, enabled: true, core: true, options: [...STATE_OPTIONS] },
        { key: "qualification", type: "text", label: "Highest qualification", placeholder: "M.Com, B.Ed", required: true, enabled: true, core: true, locked: true, half: true },
        { key: "yearsExperience", type: "number", label: "Years of teaching experience", placeholder: "5", required: false, enabled: true, core: true, half: true },
        {
            key: "subjects", type: "multiselect", label: "Subjects you can teach", required: false, enabled: true, core: true,
            options: ["Accounts", "Business Studies", "Economics", "Applied Maths"].map((v) => ({ value: v, label: v })),
        },
        {
            key: "preferredMode", type: "select", label: "Preferred mode", placeholder: "Select a mode", required: false, enabled: true, core: true,
            options: [
                { value: "ONLINE", label: "Online" },
                { value: "OFFLINE", label: "In-person (Delhi campus)" },
                { value: "HYBRID", label: "Hybrid" },
            ],
        },
        { key: "availability", type: "text", label: "Availability", placeholder: "Weekday evenings, weekends", required: false, enabled: true, core: true },
        { key: "resume", type: "file", label: "Resume (PDF/DOC)", required: false, enabled: true, core: true },
    ],
};

export const DEFAULT_REGISTER_DEF: FormDefConfig = {
    consentText: "",
    consentRequired: false,
    recipients: [],
    autoReply: NO_REPLY,
    fields: [
        { key: "fullName", type: "text", label: "Full name", placeholder: "Anjali Mehra", required: true, enabled: true, core: true, locked: true },
        { key: "email", type: "email", label: "Email address", placeholder: "anjali@example.com", required: true, enabled: true, core: true, locked: true },
        { key: "phone", type: "tel", label: "Mobile number", placeholder: "98765 43210", required: false, enabled: true, core: true, half: true },
        {
            key: "grade", type: "select", label: "Grade", placeholder: "Select grade", required: false, enabled: true, core: true, half: true,
            options: [
                { value: "XI", label: "Class XI" },
                { value: "XII", label: "Class XII" },
            ],
        },
        { key: "state", type: "select", label: "State / UT", placeholder: "Select your state (optional)", required: false, enabled: true, core: true, options: [...STATE_OPTIONS] },
    ],
};

export const DEFAULT_FORMDEFS: Record<string, FormDefConfig> = {
    contact: DEFAULT_CONTACT_DEF,
    apply: DEFAULT_APPLY_DEF,
    register: DEFAULT_REGISTER_DEF,
};

export const DEFAULT_APPLY_HERO: MastheadConfig = {
    path: "Careers / Academic hiring 2026-27",
    title: "Apply to teach at SRCC",
    lede: "Tell us about your Commerce teaching background - our academic council reviews every application and reaches out directly to shortlisted candidates.",
};

export const DEFAULT_REGISTER_HERO: MastheadConfig = {
    path: "Admissions / Open",
    title: "Register for SRCC",
    lede: "Register, optionally book a career counselling session, pay the one-time registration fee, then pick your batch. Our admissions team reviews every application before your account goes live.",
};

export const DEFAULT_COURSES_HERO: MastheadConfig = {
    path: "Programs / Admissions 2026-27",
    title: "Batches and programs",
    lede: "Every batch runs as a small live class with named faculty, recorded classes and a weekly test. Fees are billed once per batch, not per subject.",
};

export const DEFAULT_RESULTS_HERO: MastheadConfig = {
    path: "Outcomes / Results",
    title: "Results and toppers",
    lede: "Board and entrance results from our recent batches - and what our students say about getting there.",
};

export const DEFAULT_GALLERY_HERO: MastheadConfig = {
    path: "Campus / Gallery",
    title: "Life at the institute",
    lede: "Classrooms, events, felicitations and the everyday moments between classes.",
};

export const DEFAULT_BLOG_HERO: MastheadConfig = {
    path: "Updates / Blog",
    title: "Announcements and articles",
    lede: "Exam notices, study guidance and news from the academic council.",
};

export const DEFAULT_NAV: NavConfig = {
    brandName: "SRCC",
    tagline: "Commerce coaching",
    links: [
        { label: "About", href: "/about", visible: true },
        { label: "Classes", href: "/courses", visible: true },
        { label: "Faculty", href: "/team", visible: true },
        { label: "Results", href: "/results", visible: true },
        { label: "Blog", href: "/blog", visible: true },
        { label: "Contact", href: "/contact", visible: true },
    ],
    loginLabel: "Portal login",
    registerLabel: "Register",
    registerHref: "/register",
};

export const DEFAULT_FOOTER: FooterConfig = {
    ctaEyebrow: "Admissions 2026–27",
    ctaTitle: "Small classes. Named faculty. Every class recorded.",
    primaryLabel: "Register for a batch",
    primaryHref: "/register",
    secondaryLabel: "Talk to admissions",
    secondaryHref: "/contact",
    columns: [
        {
            title: "Programs",
            links: [
                { label: "All batches", href: "/courses" },
                { label: "Achiever XI", href: "/courses" },
                { label: "Achiever XII", href: "/courses" },
                { label: "Pace XI", href: "/courses" },
                { label: "Pace XII", href: "/courses" },
            ],
        },
        {
            title: "Institute",
            links: [
                { label: "About us", href: "/about" },
                { label: "Our team", href: "/team" },
                { label: "Results", href: "/results" },
                { label: "Gallery", href: "/gallery" },
                { label: "Blog", href: "/blog" },
                { label: "Contact", href: "/contact" },
            ],
        },
        {
            title: "Platform",
            links: [
                { label: "Live classes", href: "/#features" },
                { label: "Recordings", href: "/#features" },
                { label: "Test series", href: "/#features" },
                { label: "Certificates", href: "/#features" },
            ],
        },
        {
            title: "Support",
            links: [
                { label: "FAQs", href: "/#faq" },
                { label: "Fee collection", href: "/#programs" },
                { label: "Student portal", href: "/contact" },
                { label: "Apply to teach", href: "/apply-to-teach" },
            ],
        },
    ],
    reachTitle: "Reach us",
    phone: "+91 00000 00000",
    email: "hello@srcc.example",
    address: "Mumbai, India",
    copyright: "SRCC. All rights reserved.",
};

export const DEFAULT_SEO: Record<string, SeoConfig> = {
    home: {
        title: "SRCC | Coaching Institute",
        description: "Commerce coaching for Classes XI and XII: Accounts, Business Studies, Economics and Applied Maths.",
    },
    about: {
        title: "About us - SRCC",
        description: "How SRCC's Commerce coaching institute became a single live-teaching platform for Achiever and Pace batches.",
    },
    team: {
        title: "Our faculty - SRCC",
        description: "Meet SRCC's academic leadership and the subject-council faculty teaching every Achiever and Pace batch.",
    },
    contact: {
        title: "Contact us - SRCC",
        description: "Get in touch with SRCC's admissions counsellors for Achiever and Pace batch enquiries.",
    },
    "apply-to-teach": {
        title: "Apply to teach - SRCC",
        description: "Apply to join SRCC's Commerce faculty council - Achiever and Pace batch teaching opportunities.",
    },
    courses: {
        title: "Batches and programs - SRCC",
        description: "Browse SRCC's Achiever and Pace batches: subjects, fees, start dates and seats.",
    },
    results: {
        title: "Results and toppers - SRCC",
        description: "Board and entrance results from SRCC's recent batches.",
    },
    gallery: {
        title: "Gallery - SRCC",
        description: "Classrooms, events and campus life at SRCC.",
    },
    blog: {
        title: "Blog and announcements - SRCC",
        description: "Exam notices, study guidance and news from SRCC's academic council.",
    },
    register: {
        title: "Register - SRCC",
        description: "Register for SRCC - book career counselling, pay the registration fee, and pick your batch.",
    },
};

/** Ordered block ids per page - the default composition, and the catalogue the
 * admin layout editor reorders/hides. Keep in sync with each `app/**\/page.tsx`
 * and with `LAYOUT_BLOCKS` in admin's site-content page. */
export const DEFAULT_LAYOUT: Record<string, string[]> = {
    home: ["hero", "programs", "features", "stats", "testimonials", "personas", "videos", "ads", "links", "faq", "cta"],
    about: ["hero", "mission-vision", "timeline", "stats", "values", "facilities", "faculty-board", "cta"],
    team: ["hero", "leadership", "faculty-grid", "pedagogy-pillars", "counselling", "recruitment-cta"],
    contact: ["hero", "form", "faq", "campus-life", "final-cta"],
};

/** Every config row the seed script creates: [page, sectionKey, payload]. */
export const CONFIG_SEEDS: [string, string, unknown][] = [
    ["forms", "contact", DEFAULT_CONTACT_FORM],
    ["forms", "apply", DEFAULT_APPLY_FORM],
    ["forms", "register", DEFAULT_REGISTER_FORM],
    ["forms", "counselling", DEFAULT_COUNSELLING_FORM],
    ["formdef", "contact", DEFAULT_CONTACT_DEF],
    ["formdef", "apply", DEFAULT_APPLY_DEF],
    ["formdef", "register", DEFAULT_REGISTER_DEF],
    ["apply", "hero", DEFAULT_APPLY_HERO],
    ["register", "hero", DEFAULT_REGISTER_HERO],
    ["courses", "hero", DEFAULT_COURSES_HERO],
    ["results", "hero", DEFAULT_RESULTS_HERO],
    ["gallery", "hero", DEFAULT_GALLERY_HERO],
    ["blog", "hero", DEFAULT_BLOG_HERO],
    ["global", "nav", DEFAULT_NAV],
    ["global", "footer", DEFAULT_FOOTER],
    ...Object.entries(DEFAULT_SEO).map(([k, v]) => ["seo", k, v] as [string, string, unknown]),
    ...Object.entries(DEFAULT_LAYOUT).map(([k, order]) => ["layout", k, { order, hidden: [] }] as [string, string, unknown]),
];

type SectionMap = Record<string, Record<string, unknown>> | undefined;

/** Shallow-merge a stored payload over its defaults so a partially-filled or
 * older row can never leave a required field undefined. Arrays/objects in the
 * payload replace the default wholesale (admin removing an option must stick). */
export function readConfig<T extends object>(sections: SectionMap, page: string, key: string, fallback: T): T {
    const stored = sections?.[page]?.[key];
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return fallback;
    return { ...fallback, ...(stored as Partial<T>) };
}

export function readLayout(sections: SectionMap, page: string): LayoutConfig {
    const stored = readConfig<LayoutConfig>(sections, "layout", page, { order: DEFAULT_LAYOUT[page] ?? [], hidden: [] });
    return {
        order: Array.isArray(stored.order) ? stored.order : (DEFAULT_LAYOUT[page] ?? []),
        hidden: Array.isArray(stored.hidden) ? stored.hidden : [],
    };
}

/** Resolve the final render order: admin order first (ignoring unknown ids),
 * then any known block the admin's saved order predates, minus hidden ones. */
export function resolveBlockOrder(known: string[], layout: LayoutConfig): string[] {
    const knownSet = new Set(known);
    const ordered = layout.order.filter((id) => knownSet.has(id));
    const rest = known.filter((id) => !ordered.includes(id));
    return [...ordered, ...rest].filter((id) => !layout.hidden.includes(id));
}
