import {
    DashboardSquare1,
    UserMultiple1,
    UserMultiple4,
    Hat1,
    Book4,
    Comment1,
    Video,
    ClockThree,
    Layers2,
    CalendarTime,
    Wallet2,
    LabelPercent1,
    Bell1,
    Plug1,
    Envelope1,
    Megaphone1,
    Globe2,
    CertificateBadge1,
    OpenBook,
    FileTextMultiple,
    BarChart2,
    IdCard,
    HandTakingCoins,
    DoubleCheckMark,
    QuestionMarkCircle,
    Briefcase4,
    HandShake,
    CreditCard,
    type IconComponent,
} from "@/lib/navIcons";

export type NavItem = {
    href: string;
    label: string;
    icon: IconComponent;
    badgeKey?: "chat";
    description?: string;
};

export type NavSubgroup = {
    label: string;
    items: NavItem[];
};

export type NavGroup = {
    key: string;
    label: string;
    icon: IconComponent;
    items?: NavItem[];
    subgroups?: NavSubgroup[];
};

// Grouped top-navbar IA - see CLAUDE.md "Navigation paradigm" (locked
// 2026-09-11): no vertical sidebar anywhere. Redesigned 2026-09-13 from a
// flat 8-group/1-level layout into hover-opening mega-panels with real
// subgroup nesting on the two densest clusters (Classroom & Curriculum,
// Comms Center) - deliberately not a 1:1 relabel of the previous flat sidebar
// items, see the per-group comments below for what moved/merged/renamed.
export const ADMIN_NAV: NavGroup[] = [
    {
        key: "dashboard",
        label: "Dashboard",
        icon: DashboardSquare1,
        items: [{ href: "/dashboard", label: "Overview", icon: DashboardSquare1, description: "Today's snapshot across every batch" }],
    },
    {
        // Was "Academics" (flat, 7 items) - split into two subgroups by
        // intent (running classes today vs. planning/assessing them) rather
        // than one long undifferentiated list.
        key: "academics",
        label: "Classroom & Curriculum",
        icon: CalendarTime,
        subgroups: [
            {
                label: "Live & Scheduled",
                items: [
                    { href: "/batches", label: "Batches & Sections", icon: UserMultiple1, description: "Cohorts, sections, capacity" },
                    { href: "/cohorts", label: "Cohorts", icon: Layers2, description: "Group multiple batches" },
                    { href: "/schedule", label: "Schedule", icon: CalendarTime, description: "Weekly class grid" },
                    { href: "/recordings", label: "Recordings", icon: Video, description: "Past session replays" },
                ],
            },
            {
                label: "Plans & Progress",
                items: [
                    { href: "/course-plans", label: "Course Plans", icon: FileTextMultiple, description: "Topic-by-topic trackers" },
                    { href: "/exercises", label: "Test Series", icon: Book4, description: "Exam-service authoring" },
                    { href: "/attendance", label: "Attendance", icon: DoubleCheckMark, description: "Roll-call records" },
                ],
            },
        ],
    },
    {
        // Was "People" (flat) - kept flat, 4 items reads fine in one panel.
        key: "people",
        label: "People & Pipeline",
        icon: UserMultiple4,
        items: [
            { href: "/students", label: "Students", icon: UserMultiple4, description: "Student directory" },
            { href: "/teachers", label: "Teachers", icon: Hat1, description: "Faculty directory" },
            { href: "/enrollment", label: "Enrollment", icon: IdCard, description: "Signup & approval funnel" },
            { href: "/career-applications", label: "Career Applications", icon: Briefcase4, description: "Teacher applicants" },
            { href: "/referral", label: "Referrals", icon: HandShake, description: "Who referred whom" },
        ],
    },
    {
        key: "finance",
        label: "Finance",
        icon: Wallet2,
        items: [
            { href: "/payments", label: "Fee Ledger", icon: Wallet2, description: "Per-cohort billing" },
            { href: "/fees", label: "Fees & EMI", icon: CreditCard, description: "Installment plans & overrides" },
            { href: "/promo-codes", label: "Promo Codes", icon: LabelPercent1, description: "Discount codes" },
            { href: "/payroll", label: "Payroll", icon: HandTakingCoins, description: "Salary, bonuses, earnings" },
        ],
    },
    {
        // Was "Content" - renamed to make clear it covers the public site too,
        // not just LMS material.
        key: "content",
        label: "Content & Brand",
        icon: OpenBook,
        items: [
            { href: "/courses", label: "Courses", icon: OpenBook, description: "Publish-gate review" },
            { href: "/library", label: "Library", icon: Book4, description: "Physical book inventory" },
            { href: "/certificates", label: "Certificates", icon: CertificateBadge1, description: "Rules & manual issue" },
            { href: "/site-content", label: "Website CMS", icon: Globe2, description: "Landing page content" },
        ],
    },
    {
        // Was "Communication" (flat, 5 items) - split into direct 1:1 traffic
        // vs. one-to-many alerts/support, same subgroup-nesting treatment as
        // Classroom & Curriculum above.
        key: "communication",
        label: "Comms Center",
        icon: Comment1,
        subgroups: [
            {
                label: "Direct",
                items: [
                    { href: "/chat", label: "Inbox", icon: Comment1, badgeKey: "chat", description: "1:1 & group messaging" },
                    { href: "/doubts", label: "Doubt Management", icon: QuestionMarkCircle, description: "Student question queue" },
                ],
            },
            {
                label: "Broadcast",
                items: [
                    { href: "/notifications", label: "Notifications", icon: Bell1, description: "In-app alert log" },
                    { href: "/broadcasts", label: "Broadcasts", icon: Megaphone1, description: "Mass announcements" },
                ],
            },
        ],
    },
    {
        key: "reports",
        label: "Reports",
        icon: BarChart2,
        items: [
            { href: "/reports", label: "Reports & Analytics", icon: BarChart2, description: "Cross-service insights" },
            { href: "/audit-logs", label: "Audit Logs", icon: ClockThree, description: "Who did what, when" },
        ],
    },
    {
        key: "settings",
        label: "Settings",
        icon: Plug1,
        items: [
            { href: "/platform-status", label: "Platform Status", icon: Plug1, description: "Maintenance toggle" },
            { href: "/email-settings", label: "Email Settings", icon: Envelope1, description: "Templates & delivery" },
        ],
    },
];

export function groupItems(group: NavGroup): NavItem[] {
    return group.items ?? group.subgroups?.flatMap((s) => s.items) ?? [];
}

export function groupForPath(pathname: string): NavGroup {
    for (const group of ADMIN_NAV) {
        if (groupItems(group).some((i) => pathname === i.href || pathname.startsWith(i.href + "/"))) {
            return group;
        }
    }
    return ADMIN_NAV[0];
}

export function firstHref(group: NavGroup): string {
    return groupItems(group)[0]?.href ?? "/dashboard";
}
