export interface HelpArticle { topic: string; question: string; steps: string[]; href?: string; linkLabel?: string }
export const HELP: HelpArticle[] = [
    { topic: "Classes", question: "Start an online class", steps: ["Open Timetable. The class can be joined shortly before it starts.", "Allow the camera and microphone when the browser asks.", "Choose whiteboard or screen share once you are in."], href: "/schedule" },
    { topic: "Classes", question: "Take attendance", steps: ["Open Attendance and choose the class.", "Mark each student, or use Face scan where guardians have agreed.", "Check the list and save it."], href: "/attendance" },
    { topic: "Classes", question: "Plan a week, a month or the year", steps: ["Open Teaching Plan and choose the period.", "Add what you will teach, batch by batch.", "Copy an older plan to save time, and tick work off as you finish it."], href: "/planner?screen=plan.new" },
    { topic: "Classes", question: "Mark topics as taught", steps: ["Open Syllabus and choose a batch.", "Tick the topics covered in each class.", "Students see their progress at once."], href: "/course-plans" },
    { topic: "Tests", question: "Turn a PDF into a test", steps: ["Open Tests and Assignments and start a test. In step 2, choose From a PDF.", "Upload the paper and wait for the questions.", "Check the answers and difficulty, then publish."], href: "/exercises?screen=new-test" },
    { topic: "Tests", question: "Answer a doubt", steps: ["Open Doubt Queue and choose a question.", "Write the answer, or attach a picture or file.", "Mark it as answered. The student is told."], href: "/doubts" },
    { topic: "Pay and leave", question: "Ask for leave", steps: ["Open Leave and choose the dates.", "Write the reason and send it.", "The office arranges cover and you are told the decision."], href: "/leave" },
    { topic: "Pay and leave", question: "Change my bank details", steps: ["Open Salary and Bank Details.", "Enter the account number, IFSC and name exactly as the bank has them, or a UPI ID.", "Save. The next payout uses them."], href: "/earnings" },
    { topic: "Tools", question: "Get the browser plugin", steps: ["Open Apps and Plugins and choose Download the plugin.", "Unzip it and load it in Chrome or Edge, following the four steps there."], href: "/apps" },
    { topic: "Tools", question: "Keep my own to-do list", steps: ["Open Tasks and choose New task.", "Tasks from the office appear in the same list."], href: "/tasks?screen=task.new" },
];

/** Keys come from GET /getting-started, which decides whether each one is done. */
export const FIRST_STEPS: Record<string, { label: string; href: string }> = {
    profile: { label: "Finish your profile", href: "/profile" },
    payout: { label: "Add bank details", href: "/earnings" },
    syllabus: { label: "Add a syllabus", href: "/course-plans" },
    plan: { label: "Write a teaching plan", href: "/planner?screen=plan.new" },
    test: { label: "Create a test", href: "/exercises?screen=new-test" },
    class: { label: "Teach your first class", href: "/schedule" },
};

export const HELP_CONTACT = {"example": "attendance, PDF or leave", "text": "Still stuck?", "href": "/chat", "linkLabel": "Write to the office"};
