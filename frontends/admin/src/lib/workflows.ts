import { Briefcase4, CalendarTime, FileTextMultiple, HandTakingCoins, Hat1, IdCard, Layers2, Megaphone1, Telephone1, UserMultiple1, UserMultiple4, Wallet2, type IconComponent } from "@/lib/navIcons";

export interface FlowStep { title: string; help: string; href: string }
export interface Flow { key: string; title: string; purpose: string; icon: IconComponent; steps: FlowStep[] }
export interface QuickAction { label: string; href: string; icon: IconComponent; words?: string }

/** Single jobs. `?screen=` opens the form itself (hooks/useScreen.ts). The first six show on the dashboard. */
export const ACTIONS: QuickAction[] = [
    { label: "Admit a student", href: "/students?screen=new-student", icon: UserMultiple4, words: "add new admission enrol" },
    { label: "Write down an enquiry", href: "/enquiries?screen=enquiry.new", icon: Telephone1, words: "lead call walk-in" },
    { label: "Collect a fee", href: "/fees", icon: Wallet2, words: "installment payment cash upi" },
    { label: "Open a batch", href: "/batches?screen=new-batch", icon: UserMultiple1, words: "create new section" },
    { label: "Put up a notice", href: "/notices?screen=notice.new", icon: Megaphone1, words: "announcement" },
    { label: "Give someone a task", href: "/tasks?screen=task.new", icon: Briefcase4, words: "todo assign" },
    { label: "Add an expense", href: "/income-expenses?screen=expense.new", icon: HandTakingCoins, words: "rent bill cost" },
    { label: "Add a holiday or event", href: "/events?screen=date.new", icon: CalendarTime, words: "calendar date exam" },
    { label: "Write a letter or certificate", href: "/office-documents?screen=new-document", icon: FileTextMultiple, words: "bonafide leaving document gate pass" },
    { label: "Give a fee deduction", href: "/receipts?screen=new-deduction", icon: Wallet2, words: "concession discount" },
    { label: "Issue a book", href: "/library?screen=issue-book", icon: Layers2, words: "library lend" },
    { label: "Find a file", href: "/almira", icon: FileTextMultiple, words: "almira document upload storage folder" },
    { label: "Ask a teacher for a file", href: "/almira?view=REQUESTS&screen=ask-file", icon: FileTextMultiple, words: "almira pan card certificate collect" },
    { label: "Write down a visitor", href: "/visitors?screen=visitor.new", icon: IdCard, words: "reception guest gate" },
    { label: "See who needs help", href: "/student-care", icon: UserMultiple4, words: "weak attendance marks report card" },
    { label: "Add office staff", href: "/staff?screen=staff.new", icon: IdCard, words: "employee receptionist" },
];

export const FLOWS: Flow[] = [
    { key: "admit", title: "Admit a student", purpose: "From the first phone call to an ID card in hand.", icon: UserMultiple4, steps: [
        { title: "Find the enquiry", help: "Open the person and choose Add as a student. Not listed? Go to the next step.", href: "/enquiries" },
        { title: "Fill the admission form", help: "Name, batch, fee and family details. The student gets an email to set a password.", href: "/students?screen=new-student" },
        { title: "Set the installments", help: "Split the fee into dates the family agreed to.", href: "/fees?screen=new-plan" },
        { title: "Collect the first fee", help: "Open the plan, choose the installment and how it was paid.", href: "/fees" },
        { title: "Print the ID card", help: "Pick the student, then print.", href: "/id-cards" },
    ] },
    { key: "open-batch", title: "Open a new batch", purpose: "Class, teachers, students and timings, in the right order.", icon: Layers2, steps: [
        { title: "Check the class", help: "Its subjects, fee and weekly hours are copied into the batch.", href: "/cohorts" },
        { title: "Create the batch", help: "Choose teachers and students, then the weekly timings.", href: "/batches?screen=new-batch" },
        { title: "Look over the timetable", help: "Classes were made for each week. Move any that do not suit.", href: "/schedule" },
        { title: "Tell everyone", help: "Put up a notice with the start date.", href: "/notices?screen=notice.new" },
    ] },
    { key: "pay-teachers", title: "Pay the teachers", purpose: "Work out salaries, check them, pay, and keep the books right.", icon: HandTakingCoins, steps: [
        { title: "Settle leave first", help: "Leave that is still waiting changes the salary.", href: "/leaves" },
        { title: "Make the payroll run", help: "Choose the month or the session. Referral bonuses are added for you.", href: "/payroll?screen=new-run" },
        { title: "Check and finalise", help: "Open each payslip, add bonuses or deductions, then finalise the run.", href: "/payroll" },
        { title: "See the effect", help: "Paid salaries appear under money out.", href: "/income-expenses" },
    ] },
    { key: "fees", title: "Do the monthly fee round", purpose: "Find who owes, remind them, collect, and print receipts.", icon: Wallet2, steps: [
        { title: "See who owes", help: "Filter by overdue and send reminders.", href: "/payments" },
        { title: "Collect", help: "Open the plan and record how it was paid.", href: "/fees" },
        { title: "Give deductions", help: "Concessions come off the next unpaid installment.", href: "/receipts?screen=new-deduction" },
        { title: "Print receipts", help: "Every payment has a numbered receipt.", href: "/receipts" },
    ] },
    { key: "cover", title: "Cover for an absent teacher", purpose: "Approve the leave, find a substitute, and tell the students.", icon: Hat1, steps: [
        { title: "Approve the leave", help: "Open the request and decide.", href: "/leaves" },
        { title: "Arrange each class", help: "Pick a free teacher, or set a make-up class.", href: "/leaves" },
        { title: "Check the timetable", help: "See the day as students will see it.", href: "/schedule" },
    ] },
    { key: "new-year", title: "Start a new academic year", purpose: "Copy last year instead of typing it all again.", icon: CalendarTime, steps: [
        { title: "Add the session", help: "Give its name and dates, and make it current.", href: "/sessions?screen=session.new" },
        { title: "Copy last year", help: "Choose Copy into, then syllabus, plans and timetable.", href: "/sessions" },
        { title: "Add the holidays", help: "They show on every timetable.", href: "/events?screen=date.new" },
        { title: "Make the timetable", help: "Rooms and teachers are matched without clashes.", href: "/timetable-generator" },
    ] },
    { key: "papers", title: "Keep the institute's papers safe", purpose: "Licences, agreements and staff documents, with a reminder before they run out.", icon: FileTextMultiple, steps: [
        { title: "Make the folders", help: "Choose Make the usual folders, or add your own.", href: "/almira" },
        { title: "Add the files", help: "Drop them in, then set Valid until on anything that runs out.", href: "/almira" },
        { title: "Collect from teachers", help: "Ask for ID copies or certificates. You see who has sent them.", href: "/almira?view=REQUESTS&screen=ask-file" },
        { title: "Watch the dates", help: "Everything with an end date, nearest first.", href: "/almira?view=EXPIRING" },
    ] },
    { key: "help-students", title: "Help students who fall behind", purpose: "Find them early, talk to them, and follow up.", icon: UserMultiple4, steps: [
        { title: "See who needs help", help: "Low attendance, low marks, missed homework or overdue fees.", href: "/student-care" },
        { title: "Print the report card", help: "Open it from the student's row and take it to the meeting.", href: "/student-care" },
        { title: "Give someone a follow-up", help: "Set a task with a date.", href: "/tasks?screen=task.new" },
    ] },
    { key: "hire", title: "Hire a teacher", purpose: "From application to first salary.", icon: Briefcase4, steps: [
        { title: "Review the application", help: "Open an applicant, then shortlist or approve.", href: "/career-applications" },
        { title: "Set up their pay", help: "Open Pay set-up and choose a monthly, per class, percentage or session salary.", href: "/payroll" },
        { title: "Give them a batch", help: "Create one, or add them to a batch that is running.", href: "/batches" },
        { title: "Print the ID card", help: "Choose Teachers, pick the person, then print.", href: "/id-cards" },
    ] },
];
