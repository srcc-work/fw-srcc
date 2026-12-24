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
    User2,
    Rocket1,
    Megaphone1,
    Plug1,
    type IconComponent,
    BoxArchive1,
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
export const NAV: NavGroup[] = [
    {
        key: "dashboard",
        label: "Dashboard",
        icon: DashboardSquare1,
        items: [{ href: "/", label: "Overview", icon: DashboardSquare1, description: "Today at a glance" }, { href: "/workflows", label: "Workflows", icon: Rocket1, description: "Quick actions, and jobs step by step" }],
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
            { href: "/student-care", label: "Student Care", icon: HandShake, description: "Who needs help, and report cards" },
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
        key: "workspace",
        label: "Workspace",
        icon: Rocket1,
        items: [
            { href: "/almira", label: "Almira", icon: BoxArchive1, description: "Your files, sharing and file requests" },
            { href: "/tasks", label: "Tasks", icon: DoubleCheckMark, description: "From the office, and your own" },
            { href: "/notices", label: "Notices & Dates", icon: Megaphone1, description: "Notice board, holidays and events" },
            { href: "/apps", label: "Apps & Plugins", icon: Plug1, description: "Browser plugin, PDF to test, tools" },
            { href: "/ideas", label: "Ideas & What's New", icon: Rocket1, description: "Suggest, vote and follow" },
            { href: "/help", label: "Help Centre", icon: QuestionMarkCircle, description: "How to do things, step by step" },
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

export const HOME = "/";
export const PORTAL_NAME = "Teacher portal";
export const PROFILE_ITEM: NavItem = { href: "/profile", label: "Profile and settings", icon: User2, description: "Your details, password and sign-in" };

export const groupItems = (group: NavGroup): NavItem[] => group.items ?? group.subgroups?.flatMap((s) => s.items) ?? [];

export const isActivePath = (pathname: string, href: string) => pathname === href || (href !== "/" && pathname.startsWith(href + "/"));

export const groupForPath = (pathname: string): NavGroup => NAV.find((g) => groupItems(g).some((i) => isActivePath(pathname, i.href))) ?? NAV[0];

/** The menu entry for exactly this page. Pages inside it (one record, one editor) bring their own title. */
export const findNavItem = (pathname: string): NavItem | undefined => [...NAV.flatMap(groupItems), PROFILE_ITEM].find((i) => i.href === pathname);

export const firstHref = (group: NavGroup): string => groupItems(group)[0]?.href ?? HOME;
