import { Book4, CalendarTime, OpenBook, Pencil1, QuestionMarkCircle, Rocket1, StarFat, TrendUp2, UserMultiple1, Video, Wallet2 } from "@tailgrids/icons";
import type { ComponentType, SVGProps } from "react";

type IconComponent = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;
export interface FlowStep { title: string; help: string; href: string }
export interface Flow { key: string; title: string; purpose: string; icon: IconComponent; steps: FlowStep[] }
export interface QuickAction { label: string; href: string; icon: IconComponent; words?: string }

/** Single jobs. `?screen=` opens the form itself (hooks/useScreen.ts). The first six show on the dashboard. */
export const ACTIONS: QuickAction[] = [
    { label: "Join my class", href: "/schedule", icon: CalendarTime, words: "live timetable" },
    { label: "Ask a doubt", href: "/doubts?screen=ask", icon: QuestionMarkCircle, words: "question help" },
    { label: "Take a test", href: "/exercises", icon: Pencil1, words: "exam mcq" },
    { label: "Submit homework", href: "/assignments", icon: Book4, words: "assignment" },
    { label: "Pay my fees", href: "/fees", icon: Wallet2, words: "installment receipt" },
    { label: "Watch a recording", href: "/recordings", icon: Video, words: "missed class" },
    { label: "Borrow a book", href: "/library", icon: OpenBook, words: "library" },
    { label: "Ask for a study seat", href: "/library?screen=study-seat", icon: OpenBook, words: "study room reading desk" },
    { label: "Plan my study", href: "/study-plan?screen=study.new", icon: CalendarTime, words: "timer list revision" },
    { label: "Print my report card", href: "/report-card", icon: TrendUp2, words: "marks attendance" },
    { label: "Rate a class", href: "/feedback", icon: StarFat, words: "feedback teacher" },
    { label: "Refer a friend", href: "/referral", icon: UserMultiple1, words: "invite" },
    { label: "Share an idea", href: "/ideas?screen=idea.new", icon: Rocket1, words: "suggest" },
];

export const FLOWS: Flow[] = [
    { key: "catch-up", title: "Catch up on a missed class", purpose: "Watch it, read the notes, and ask what is unclear.", icon: Video, steps: [
        { title: "Watch the recording", help: "Every online class is here soon after it ends.", href: "/recordings" },
        { title: "Read the notes", help: "Sorted by subject and chapter.", href: "/resources" },
        { title: "Do the homework", help: "See what is due and hand it in.", href: "/assignments" },
        { title: "Ask what is unclear", help: "Your teacher answers here.", href: "/doubts?screen=ask" },
    ] },
    { key: "prepare", title: "Prepare for a test", purpose: "Work on your weak topics first.", icon: TrendUp2, steps: [
        { title: "Find your weak topics", help: "Your report card lists the topics that cost you marks.", href: "/report-card" },
        { title: "Plan the week", help: "Put each topic on a day, then study with the timer.", href: "/study-plan?screen=study.new" },
        { title: "Go over the lessons", help: "Watch the lessons for those topics again.", href: "/courses" },
        { title: "Practise", help: "Take a test. You see the result at once.", href: "/exercises" },
    ] },
    { key: "fees", title: "Pay your fees", purpose: "See what is due, pay, and keep the receipt.", icon: Wallet2, steps: [
        { title: "See what is due and pay", help: "Installments, deductions and receipts are all on this page.", href: "/fees" },
        { title: "Refer a friend", help: "Your reward comes off your next installment.", href: "/referral" },
    ] },
];
