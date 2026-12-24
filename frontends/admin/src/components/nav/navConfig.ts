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
        label: "Classes & Teaching",
        icon: CalendarTime,
        subgroups: [
            {
                label: "Live & Scheduled",
                items: [
                    { href: "/batches", label: "Batches", icon: UserMultiple1, description: "Teachers, timings, capacity" },
                    { href: "/cohorts", label: "Classes", icon: Layers2, description: "Class, subjects and fee" },
                    { href: "/schedule", label: "Timetable", icon: CalendarTime, description: "Weekly class timetable" },
                    { href: "/timetable-generator", label: "Make a Timetable", icon: CalendarTime, description: "Online, offline and rooms, without clashes" },
                    { href: "/leaves", label: "Leave & Substitutes", icon: Hat1, description: "Teacher leave, cover, make-up classes" },
                    { href: "/recordings", label: "Recordings", icon: Video, description: "Past session replays" },
                ],
            },
            {
                label: "Plans & Progress",
                items: [
                    { href: "/sessions", label: "Academic Sessions", icon: ClockThree, description: "Yearly set-up and copy" },
                    { href: "/course-plans", label: "Syllabus", icon: FileTextMultiple, description: "Topics covered in each batch" },
                    { href: "/teaching-plans", label: "Teaching Plans", icon: Briefcase4, description: "Teachers' plans and work log" },
                    { href: "/exercises", label: "Test Series", icon: Book4, description: "Exam-service authoring" },
                    { href: "/attendance", label: "Attendance", icon: DoubleCheckMark, description: "Roll-call records" },
                ],
            },
        ],
    },
    {
        // Was "People" (flat) - kept flat, 4 items reads fine in one panel.
        key: "people",
        label: "People & Admissions",
        icon: UserMultiple4,
        items: [
            { href: "/students", label: "Students", icon: UserMultiple4, description: "Student directory" },
            { href: "/teachers", label: "Teachers", icon: Hat1, description: "Faculty directory" },
            { href: "/enrollment", label: "Admissions", icon: IdCard, description: "Applications and approval" },
            { href: "/career-applications", label: "Career Applications", icon: Briefcase4, description: "Teacher applicants" },
            { href: "/referral", label: "Referrals", icon: HandShake, description: "Referrals, rewards and bonuses" },
            { href: "/office-documents", label: "Office Documents", icon: FileTextMultiple, description: "Certificates, letters and gate passes" },
            { href: "/id-cards", label: "ID Cards", icon: IdCard, description: "Print student and teacher cards" },
            { href: "/face-attendance", label: "Face Attendance", icon: UserMultiple1, description: "Consent and set-up for face scan" },
        ],
    },
    {
        key: "finance",
        label: "Finance",
        icon: Wallet2,
        items: [
            { href: "/payments", label: "Fee Ledger", icon: Wallet2, description: "Fees by class" },
            { href: "/receipts", label: "Receipts & Deductions", icon: FileTextMultiple, description: "Print receipts, give concessions" },
            { href: "/fees", label: "Fees & EMI", icon: CreditCard, description: "Installment plans & overrides" },
            { href: "/promo-codes", label: "Promo Codes", icon: LabelPercent1, description: "Discount codes" },
            { href: "/payroll", label: "Payroll", icon: HandTakingCoins, description: "Salary, bonuses, earnings" },
        ],
    },
    {
        // Was "Content" - renamed to make clear it covers the public site too,
        // not just LMS material.
        key: "content",
        label: "Library & Website",
        icon: OpenBook,
        items: [
            { href: "/courses", label: "Subjects", icon: OpenBook, description: "Review recorded lessons" },
            { href: "/library", label: "Book Library", icon: Book4, description: "Books, issue and return" },
            { href: "/study-room", label: "Study Room", icon: Layers2, description: "Seats, time slots and fees" },
            { href: "/certificates", label: "Certificates", icon: CertificateBadge1, description: "Rules & manual issue" },
            { href: "/site-content", label: "Website CMS", icon: Globe2, description: "Landing page content" },
        ],
    },
    {
        // Was "Communication" (flat, 5 items) - split into direct 1:1 traffic
        // vs. one-to-many alerts/support, same subgroup-nesting treatment as
        // Classroom & Curriculum above.
        key: "communication",
        label: "Messages",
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
                    { href: "/whatsapp", label: "WhatsApp", icon: Comment1, description: "Permissions, settings and message log" },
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
