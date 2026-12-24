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
    User2,
    Telephone1,
    Rocket1,
    type IconComponent,
    BoxArchive1,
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
export const NAV: NavGroup[] = [
    {
        key: "dashboard",
        label: "Dashboard",
        icon: DashboardSquare1,
        items: [{ href: "/dashboard", label: "Overview", icon: DashboardSquare1, description: "Today's snapshot across every batch" }, { href: "/workflows", label: "Workflows", icon: Rocket1, description: "Quick actions, and jobs step by step" }],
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
            { href: "/enquiries", label: "Enquiries", icon: Telephone1, description: "New leads, notes and follow-ups" },
            { href: "/students", label: "Students", icon: UserMultiple4, description: "Student directory" },
            { href: "/student-care", label: "Student Care", icon: HandShake, description: "Who needs help, and report cards" },
            { href: "/teachers", label: "Teachers", icon: Hat1, description: "Faculty directory" },
            { href: "/enrollment", label: "Admissions", icon: IdCard, description: "Applications and approval" },
            { href: "/staff", label: "Office Staff", icon: Briefcase4, description: "Reception, accounts and support" },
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
            { href: "/income-expenses", label: "Income & Expenses", icon: BarChart2, description: "Money in, money out and the surplus" },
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
                    { href: "/notices", label: "Notice Board", icon: Megaphone1, description: "Notices for students and teachers" },
                    { href: "/notifications", label: "Notifications", icon: Bell1, description: "In-app alert log" },
                    { href: "/whatsapp", label: "WhatsApp", icon: Comment1, description: "Permissions, settings and message log" },
                    { href: "/broadcasts", label: "Broadcasts", icon: Megaphone1, description: "Mass announcements" },
                ],
            },
        ],
    },
    {
        key: "workspace",
        label: "Workspace",
        icon: Rocket1,
        items: [
            { href: "/almira", label: "Almira", icon: BoxArchive1, description: "Your files, sharing and file requests" },
            { href: "/visitors", label: "Visitor Book", icon: IdCard, description: "Who came in, and who is still here" },
            { href: "/tasks", label: "Tasks", icon: DoubleCheckMark, description: "Who does what, and by when" },
            { href: "/events", label: "Holidays & Events", icon: CalendarTime, description: "Dates shown on every timetable" },
            { href: "/ideas", label: "Ideas & Roadmap", icon: Rocket1, description: "Ideas, votes, plans and what's new" },
            { href: "/apps", label: "Apps & Plugins", icon: Plug1, description: "WhatsApp, AI, payments, browser plugin" },
            { href: "/help", label: "Help Centre", icon: QuestionMarkCircle, description: "How to do things, step by step" },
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

export const HOME = "/dashboard";
export const PORTAL_NAME = "Office";
export const PROFILE_ITEM: NavItem = { href: "/profile", label: "Profile and settings", icon: User2, description: "Your details, password and sign-in" };

/** Pages opened from another page, with the menu entry they belong to. */
const INNER_PAGES: (NavItem & { parent: string })[] = [
    { href: "/certificate-templates", parent: "/certificates", label: "Certificate templates", icon: CertificateBadge1, description: "Backgrounds and fields for printed certificates" },
    { href: "/certificate-templates/new", parent: "/certificates", label: "New certificate template", icon: CertificateBadge1, description: "Upload a background, then place the fields" },
];

export const groupItems = (group: NavGroup): NavItem[] => group.items ?? group.subgroups?.flatMap((s) => s.items) ?? [];

export const isActivePath = (pathname: string, href: string) => pathname === href || (href !== "/" && pathname.startsWith(href + "/"));

const menuPath = (pathname: string) => INNER_PAGES.find((p) => isActivePath(pathname, p.href))?.parent ?? pathname;

export const groupForPath = (pathname: string): NavGroup => NAV.find((g) => groupItems(g).some((i) => isActivePath(menuPath(pathname), i.href))) ?? NAV[0];

/** The menu entry for exactly this page. Pages inside it (one record, one editor) bring their own title. */
export const findNavItem = (pathname: string): NavItem | undefined => [...NAV.flatMap(groupItems), PROFILE_ITEM, ...INNER_PAGES].find((i) => i.href === pathname);

export const firstHref = (group: NavGroup): string => groupItems(group)[0]?.href ?? HOME;
