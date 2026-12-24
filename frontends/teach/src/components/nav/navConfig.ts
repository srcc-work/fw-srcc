import {
    DashboardSquare1,
    CalendarTime,
    UserMultiple1,
    Hat1,
    FileTextMultiple,
    DoubleCheckMark,
    Book4,
    QuestionMarkCircle,
    OpenBook,
    Video,
    Wallet2,
    Comment1,
    Bell1,
    Gear1,
    LabelPercent1,
    HandShake,
    type IconComponent,
} from "@/lib/navIcons";

export type NavItem = { href: string; label: string; icon: IconComponent; badgeKey?: "chat"; description?: string };
export type NavSubgroup = { label: string; items: NavItem[] };
export type NavGroup = { key: string; label: string; icon: IconComponent; items?: NavItem[]; subgroups?: NavSubgroup[] };

// Grouped top-navbar IA for the teacher app - see CLAUDE.md "Navigation
// paradigm" (locked 2026-09-11): no vertical sidebar, domain clusters up top,
// hover-opening mega-panel + contextual sub-tab strip once inside one.
// Redesigned 2026-09-13: was 8 flat 1-item-heavy groups (Classes/Attendance
// split, Assessments/Doubt Queue split) - merged the thin single-item groups
// into two subgrouped clusters below so the top bar reads as fewer, denser
// domains instead of a long flat list.
export const TEACH_NAV: NavGroup[] = [
    {
        key: "dashboard",
        label: "Dashboard",
        icon: DashboardSquare1,
        items: [{ href: "/", label: "Overview", icon: DashboardSquare1, description: "Today at a glance" }],
    },
    {
        // Was "Live Classes" (flat, 4) + "Attendance" (its own 1-item group) -
        // merged: running class logistics vs. the tracking that happens
        // around it.
        key: "classroom",
        label: "Classroom",
        icon: CalendarTime,
        subgroups: [
            {
                label: "Run",
                items: [
                    { href: "/schedule", label: "Timetable", icon: CalendarTime, description: "Upcoming and live classes" },
                    { href: "/planner", label: "Teaching Plan", icon: FileTextMultiple, description: "Plan by day, week, month or year" },
                    { href: "/batches", label: "My Batches", icon: UserMultiple1, description: "Rosters you teach" },
                    { href: "/students", label: "My Students", icon: Hat1, description: "Cross-batch student list" },
                ],
            },
            {
                label: "Track",
                items: [
                    { href: "/course-plans", label: "Syllabus", icon: FileTextMultiple, description: "Topics covered per class" },
                    { href: "/attendance", label: "Attendance", icon: DoubleCheckMark, description: "Present/Absent/Late/Excused" },
                    { href: "/courses", label: "Subjects", icon: OpenBook, description: "Recorded lessons" },
                    { href: "/tools", label: "Class Tools", icon: LabelPercent1, description: "Calculator, journal, GST, interest" },
                ],
            },
        ],
    },
    {
        // Was "Assessments" (1 item) + "Doubt Queue" (own 1-item group) -
        // merged into one "Assess & Answer" cluster.
        key: "assess",
        label: "Assess & Answer",
        icon: Book4,
        items: [
            { href: "/exercises", label: "Tests & Assignments", icon: Book4, description: "Author, grade, weak-point view" },
            { href: "/doubts", label: "Doubt Queue", icon: QuestionMarkCircle, description: "Student questions to resolve" },
        ],
    },
    {
        key: "recordings",
        label: "Recordings",
        icon: Video,
        items: [{ href: "/recordings", label: "My Recordings", icon: Video, description: "Replay past sessions" }],
    },
    {
        key: "finance",
        label: "Pay & Leave",
        icon: Wallet2,
        items: [
            { href: "/earnings", label: "Salary & Bank Details", icon: Wallet2, description: "Payslips and payout account" },
            { href: "/leave", label: "Leave", icon: CalendarTime, description: "Ask for leave" },
            { href: "/certificates", label: "Certificates", icon: FileTextMultiple, description: "Certificates you have received" },
            { href: "/referral", label: "Refer a Student", icon: HandShake, description: "Your code and bonus" },
        ],
    },
    {
        key: "communication",
        label: "Communication",
        icon: Comment1,
        items: [
            { href: "/chat", label: "Inbox", icon: Comment1, badgeKey: "chat", description: "1:1 & group messaging" },
            { href: "/notifications", label: "Notifications", icon: Bell1, description: "In-app alert log" },
        ],
    },
    {
        key: "settings",
        label: "Settings",
        icon: Gear1,
        items: [
            { href: "/profile", label: "Profile & Settings", icon: Gear1, description: "Account, availability" },
        ],
    },
];

export function groupItems(group: NavGroup): NavItem[] {
    return group.items ?? group.subgroups?.flatMap((s) => s.items) ?? [];
}

export function groupForPath(pathname: string): NavGroup {
    for (const group of TEACH_NAV) {
        if (groupItems(group).some((i) => pathname === i.href || (i.href !== "/" && pathname.startsWith(i.href + "/")))) {
            return group;
        }
    }
    return TEACH_NAV[0];
}

export function firstHref(group: NavGroup): string {
    return groupItems(group)[0]?.href ?? "/";
}
