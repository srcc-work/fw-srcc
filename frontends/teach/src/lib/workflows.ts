import { Book4, CalendarTime, DoubleCheckMark, FileTextMultiple, HandShake, OpenBook, QuestionMarkCircle, Rocket1, Wallet2, type IconComponent } from "@/lib/navIcons";

export interface FlowStep { title: string; help: string; href: string }
export interface Flow { key: string; title: string; purpose: string; icon: IconComponent; steps: FlowStep[] }
export interface QuickAction { label: string; href: string; icon: IconComponent; words?: string }

/** Single jobs. `?screen=` opens the form itself (hooks/useScreen.ts). The first six show on the dashboard. */
export const ACTIONS: QuickAction[] = [
    { label: "Take attendance", href: "/attendance", icon: DoubleCheckMark, words: "roll call present absent" },
    { label: "Make a test", href: "/exercises?screen=new-test", icon: Book4, words: "exercise mcq pdf questions" },
    { label: "Add to my plan", href: "/planner?screen=plan.new", icon: FileTextMultiple, words: "teaching plan week" },
    { label: "Answer doubts", href: "/doubts", icon: QuestionMarkCircle, words: "question" },
    { label: "Ask for leave", href: "/leave", icon: CalendarTime, words: "holiday absent" },
    { label: "See my payslips", href: "/earnings", icon: Wallet2, words: "salary bank" },
    { label: "Create a subject", href: "/courses?screen=new-subject", icon: OpenBook, words: "lessons recorded" },
    { label: "Write down a task", href: "/tasks?screen=task.new", icon: DoubleCheckMark, words: "todo" },
    { label: "Find a file", href: "/almira", icon: FileTextMultiple, words: "almira document upload storage folder notes" },
    { label: "See who needs help", href: "/student-care", icon: DoubleCheckMark, words: "weak attendance marks report card" },
    { label: "Refer a student", href: "/referral", icon: HandShake, words: "bonus code" },
    { label: "Share an idea", href: "/ideas?screen=idea.new", icon: Rocket1, words: "suggest feedback" },
];

export const FLOWS: Flow[] = [
    { key: "class-day", title: "Teach a class", purpose: "Before, during and after, so nothing is left for the evening.", icon: CalendarTime, steps: [
        { title: "Open the class", help: "Join from the timetable. It is recorded by itself.", href: "/schedule" },
        { title: "Take attendance", help: "By hand, by ID card, or by face scan.", href: "/attendance" },
        { title: "Mark what you taught", help: "Tick the topics on the syllabus. Students see it.", href: "/course-plans" },
        { title: "Close your plan", help: "Mark the plan as done to keep your work log.", href: "/planner" },
    ] },
    { key: "test", title: "Give a test", purpose: "From a PDF or your own questions to marked papers.", icon: Book4, steps: [
        { title: "Make the test", help: "Type questions, or choose From a PDF and check them.", href: "/exercises?screen=new-test" },
        { title: "Grade the answers", help: "Multiple choice is marked for you. Written answers wait here.", href: "/exercises" },
        { title: "Help the weak topics", help: "Answer the doubts that came out of the test.", href: "/doubts" },
    ] },
    { key: "plan", title: "Plan the week", purpose: "Know what to teach each day, and see what the office needs.", icon: FileTextMultiple, steps: [
        { title: "See your classes", help: "Holidays and events are on the timetable too.", href: "/schedule" },
        { title: "Write the plan", help: "By day, week, month or year. Copy plans brings back an older one.", href: "/planner?screen=plan.new" },
        { title: "Check your tasks", help: "What the office asked for, and by when.", href: "/tasks" },
    ] },
    { key: "material", title: "Share study material", purpose: "Keep it once in your Almira, use it in every batch.", icon: OpenBook, steps: [
        { title: "Add the files", help: "One folder for each chapter works well.", href: "/almira" },
        { title: "Share the folder with a batch", help: "Press the share button on the folder. Students find it under Resources.", href: "/almira" },
        { title: "Set homework from it", help: "In a class, open Homework and choose From Almira.", href: "/schedule" },
        { title: "Make a test from a PDF", help: "In the questions step choose From a PDF, then From Almira.", href: "/exercises?screen=new-test" },
    ] },
    { key: "salary", title: "Get paid without delay", purpose: "Keep your bank details right and check each payslip.", icon: Wallet2, steps: [
        { title: "Add your bank details", help: "Name, IFSC, account number and UPI ID.", href: "/earnings" },
        { title: "Ask for leave in time", help: "Late requests can change the salary.", href: "/leave" },
        { title: "Refer a student", help: "The bonus is added to your payslip.", href: "/referral" },
    ] },
];
