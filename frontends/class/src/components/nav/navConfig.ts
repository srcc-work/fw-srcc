import type { ComponentType, SVGProps } from "react";
import {
    DashboardSquare1,
    Book4,
    CalendarTime,
    Pencil1,
    Video,
    Message1,
    QuestionMarkCircle,
    Wallet2,
    OpenBook,
    CertificateBadge1,
    UserMultiple1,
    StarFat,
    TrendUp2,
    Folder1,
    LabelPercent1,
} from "@tailgrids/icons";

type IconComponent = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

export type NavItem = { href: string; label: string; icon: IconComponent; badgeKey?: "chat"; description?: string };
export type NavSubgroup = { label: string; items: NavItem[] };
export type NavGroup = { key: string; label: string; icon: IconComponent; items?: NavItem[]; subgroups?: NavSubgroup[] };

// Grouped top-navbar IA for the student app - see CLAUDE.md "Navigation
// paradigm". Redesigned 2026-09-13: was a flat 7-item bar + a 9-item
// click-only "More" overflow list (16 items total, single level) - merged
// into 6 hover-opening domain clusters, two of them subgrouped, matching
// the mega-panel pattern admin/teach now use for a consistent feel across
// all 3 dashboard apps.
export const CLASS_NAV: NavGroup[] = [
    {
        key: "dashboard",
        label: "Dashboard",
        icon: DashboardSquare1,
        items: [{ href: "/", label: "Dashboard", icon: DashboardSquare1, description: "Today at a glance" }],
    },
    {
        // Was: Dashboard/My Batches/Schedule/Exercises/Doubt Desk/Recordings
        // spread flat across the primary bar - split by intent (attending
        // class vs. working through assigned material).
        key: "classroom",
        label: "Classroom",
        icon: CalendarTime,
        subgroups: [
            {
                label: "Live & Recorded",
                items: [
                    { href: "/schedule", label: "Timetable", icon: CalendarTime, description: "Upcoming & live classes" },
                    { href: "/batches", label: "My Batches", icon: Book4, description: "Your classes and batches" },
                    { href: "/recordings", label: "Recordings", icon: Video, description: "Replay past sessions" },
                ],
            },
            {
                label: "Coursework",
                items: [
                    { href: "/exercises", label: "Exercises", icon: Pencil1, description: "Tests & assignments" },
                    { href: "/assignments", label: "Assignments", icon: Pencil1, description: "Homework to submit" },
                    { href: "/doubts", label: "Doubt Desk", icon: QuestionMarkCircle, description: "Ask & track questions" },
                ],
            },
        ],
    },
    {
        // Was scattered across "More": My Courses/Library/Performance/
        // Certificates - grouped as one learning-progress cluster.
        key: "learning",
        label: "Learning Hub",
        icon: OpenBook,
        subgroups: [
            {
                label: "Content",
                items: [
                    { href: "/courses", label: "My Subjects", icon: OpenBook, description: "Recorded lessons" },
                    { href: "/resources", label: "Resources", icon: Folder1, description: "Notes by topic/chapter" },
                    { href: "/library", label: "Library", icon: Book4, description: "Books and study room seat" },
                    { href: "/tools", label: "Class Tools", icon: LabelPercent1, description: "Calculator, journal, GST, interest" },
                ],
            },
            {
                label: "Progress",
                items: [
                    { href: "/performance", label: "Performance", icon: TrendUp2, description: "Weak-point analysis" },
                    { href: "/certificates", label: "Certificates", icon: CertificateBadge1, description: "Earned certificates" },
                ],
            },
        ],
    },
    {
        key: "chat",
        label: "Chat",
        icon: Message1,
        items: [{ href: "/chat", label: "Chat", icon: Message1, badgeKey: "chat", description: "Message teachers & peers" }],
    },
    {
        key: "fees",
        label: "Fees",
        icon: Wallet2,
        items: [{ href: "/fees", label: "Fees", icon: Wallet2, description: "Dues, deductions and receipts" }],
    },
    {
        // Was: Referral/Feedback/Support, thin tail-end items in the old
        // "More" list - grouped as one lightweight "extras" cluster.
        key: "community",
        label: "Community",
        icon: UserMultiple1,
        items: [
            { href: "/referral", label: "Referral", icon: UserMultiple1, description: "Refer a friend, save on fees" },
            { href: "/feedback", label: "Feedback", icon: StarFat, description: "Rate your classes" },
        ],
    },
];

export function groupItems(group: NavGroup): NavItem[] {
    return group.items ?? group.subgroups?.flatMap((s) => s.items) ?? [];
}

export function groupForPath(pathname: string): NavGroup {
    for (const group of CLASS_NAV) {
        if (groupItems(group).some((i) => pathname === i.href || pathname.startsWith(i.href + "/"))) {
            return group;
        }
    }
    return CLASS_NAV[0];
}

export function firstHref(group: NavGroup): string {
    return groupItems(group)[0]?.href ?? "/";
}
