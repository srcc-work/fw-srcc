export interface HelpArticle { topic: string; question: string; steps: string[]; href?: string; linkLabel?: string }
export const HELP: HelpArticle[] = [
    { topic: "Admissions", question: "Turn an enquiry into a student", steps: ["Open Enquiries and choose the person.", "Choose Add as a student. Name, phone and email are filled in.", "Pick the batch and the fee, then create the student. They get an email to set their password, and the enquiry moves to Joined."], href: "/workflows/admit" },
    { topic: "Admissions", question: "Approve someone who registered on the website", steps: ["Open Admissions and choose Registrations.", "Check the form and the registration fee.", "Approve and pick a batch, or reject with a reason."], href: "/enrollment" },
    { topic: "Admissions", question: "Print ID cards", steps: ["Open ID Cards and choose students or teachers.", "Pick the people. Missing photos are marked.", "Choose Print."], href: "/id-cards" },
    { topic: "Classes", question: "Make a timetable without clashes", steps: ["Add your rooms and the hours each teacher is free.", "Open Make a Timetable, choose the batches and the mode, then generate.", "Check the result and save it. Classes are created from it."], href: "/timetable-generator" },
    { topic: "Classes", question: "Start a new academic year", steps: ["Open Academic Sessions and add the new session.", "Choose Copy into, and pick last year.", "Choose syllabus, plans and timetable. Students are not copied."], href: "/workflows/new-year" },
    { topic: "Classes", question: "Find someone to cover for a teacher on leave", steps: ["Open Leave and Substitutes and approve the request.", "Choose a free teacher for each class, or set a make-up class.", "Students and teachers are told by themselves."], href: "/workflows/cover" },
    { topic: "Classes", question: "Add a holiday", steps: ["Open Holidays and Events and choose Add a date.", "If classes are still planned that day, you are told how many.", "Move or cancel them on the Timetable page."], href: "/events?screen=date.new" },
    { topic: "Classes", question: "Move or cancel one class", steps: ["Open Timetable and switch to List. Choose the pencil on the class.", "Change the date or time and save, or choose Cancel class and write the reason.", "Students and the teacher are told. A class that already has homework or notes can only be moved."], href: "/schedule" },
    { topic: "Fees", question: "Record a fee paid in cash", steps: ["Open Fees and EMI and find the student.", "Choose the installment and Collect, then how it was paid.", "A receipt is made. Print it from Receipts and Deductions."], href: "/fees" },
    { topic: "Fees", question: "Give a concession", steps: ["Open Receipts and Deductions.", "Choose the student, the amount and the reason.", "It comes off the next unpaid installment."], href: "/receipts?screen=new-deduction" },
    { topic: "Fees", question: "See whether we made a surplus", steps: ["Open Income and Expenses and choose a period.", "Fees, study room and teacher pay are counted already.", "Add rent, bills and other costs with Add expense."], href: "/income-expenses" },
    { topic: "Fees", question: "Pay salaries", steps: ["Open Payroll and make a run for the month, or for the session.", "Check bonuses, deductions and referral bonuses, then finalise.", "Mark each payslip as paid with its reference."], href: "/workflows/pay-teachers" },
    { topic: "Files", question: "Keep and find documents", steps: ["Open Almira and add files, or drop them on the page.", "Use folders, stars and search. Only you see a file until you share it.", "Set Valid until on licences and agreements to be reminded before they run out."], href: "/almira" },
    { topic: "Files", question: "Collect documents from teachers", steps: ["Open Almira, then File requests, and choose Ask for a file.", "Say what you need, by when, and from whom.", "Open what they send. Choose Received, or Ask again if it is not right."], href: "/almira?view=REQUESTS&screen=ask-file" },
    { topic: "Files", question: "Get back a deleted file", steps: ["Open Almira, then Bin, and choose Restore.", "Files stay there for 30 days."], href: "/almira?view=BIN" },
    { topic: "Classes", question: "Find students who are falling behind", steps: ["Open Student Care. Each student is listed with the reason.", "Open the report card, or choose Write to send a message."], href: "/student-care" },
    { topic: "Office", question: "Keep a visitor book", steps: ["Open Visitor Book and choose New visitor.", "Press Has left when they go."], href: "/visitors" },
    { topic: "Office", question: "Tell everyone something", steps: ["Open Notice Board and choose New notice.", "Choose who sees it and until when.", "Leave Send a notification on to reach phones too."], href: "/notices?screen=notice.new" },
    { topic: "Office", question: "Use the browser plugin and board", steps: ["Open Apps and Plugins, choose Download the plugin and follow the four steps.", "Browser in the panel searches and keeps favourites. Board opens a page to draw and write on.", "Save to Almira keeps the board as a PDF."], href: "/apps" },
    { topic: "Office", question: "Connect WhatsApp, payments or AI", steps: ["Open Apps and Plugins.", "Each service shows whether it is connected and how to connect it.", "Your developer puts the keys on the server."], href: "/apps" },
    { topic: "Office", question: "Decide what to improve next", steps: ["Open Ideas and Roadmap. Students and teachers send ideas and vote.", "Edit an idea to plan it, reply, or mark it as ready.", "Ideas marked ready appear under What's new for everyone."], href: "/ideas" },
];

/** Keys come from GET /getting-started, which decides whether each one is done. */
export const FIRST_STEPS: Record<string, { label: string; href: string }> = {
    session: { label: "Add the academic session", href: "/sessions?screen=session.new" },
    class: { label: "Create a class", href: "/cohorts?screen=class.new" },
    teacher: { label: "Add a teacher", href: "/teachers" },
    batch: { label: "Open a batch", href: "/batches?screen=new-batch" },
    student: { label: "Admit a student", href: "/students?screen=new-student" },
    timetable: { label: "Make the timetable", href: "/timetable-generator" },
    fees: { label: "Set up fees", href: "/fees?screen=new-plan" },
    notice: { label: "Put up a notice", href: "/notices?screen=notice.new" },
};

export const HELP_CONTACT = {"example": "fees, timetable or salary", "text": "Something missing or not working?", "href": "/ideas", "linkLabel": "Write it down under Ideas"};
