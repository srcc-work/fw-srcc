export interface HelpArticle { topic: string; question: string; steps: string[]; href?: string; linkLabel?: string }
export const HELP: HelpArticle[] = [
    { topic: "Classes", question: "Start an online class", steps: ["Open Timetable. The class can be joined shortly before it starts.", "Allow the camera and microphone when the browser asks.", "Choose whiteboard or screen share once you are in."], href: "/schedule" },
    { topic: "Classes", question: "Take attendance", steps: ["Open Attendance and choose the class.", "Mark each student, or use Face scan where guardians have agreed.", "Check the list and save it."], href: "/attendance" },
    { topic: "Classes", question: "Plan a week, a month or the year", steps: ["Open Teaching Plan and choose the period.", "Add what you will teach, batch by batch.", "Choose Copy plans to reuse an older period, and mark work done as you finish it."], href: "/planner?screen=plan.new" },
    { topic: "Classes", question: "Mark topics as taught", steps: ["Open Syllabus and choose a batch.", "Tick the topics covered in each class.", "Students see their progress at once."], href: "/course-plans" },
    { topic: "Tests", question: "Turn a PDF into a test", steps: ["Open Tests and Assignments and start a test. In step 2, choose From a PDF.", "Upload the paper and wait for the questions.", "Check the answers and difficulty, then publish."], href: "/exercises?screen=new-test" },
    { topic: "Tests", question: "Answer a doubt", steps: ["Open Doubt Queue and choose a question.", "Write the answer, or attach a picture or file.", "Mark it as answered. The student is told."], href: "/doubts" },
    { topic: "Pay and leave", question: "Ask for leave", steps: ["Open Leave and choose the dates.", "Write the reason and send it.", "The office arranges cover and you are told the decision."], href: "/leave" },
    { topic: "Pay and leave", question: "Change my bank details", steps: ["Open Salary and Bank Details.", "Enter the account number, IFSC and name exactly as the bank has them, or a UPI ID.", "Save. The next payout uses them."], href: "/earnings" },
    { topic: "Files", question: "Keep my files in one place", steps: ["Open Almira and add files, or drop them on the page.", "Only you see a file until you share it."], href: "/almira" },
    { topic: "Files", question: "Give study material to a batch", steps: ["Open Almira and press the share button beside a file or folder.", "Tick the batch and save. Students find it on their Resources page."], href: "/almira" },
    { topic: "Files", question: "Send the office a file it asked for", steps: ["Open Almira, then File requests.", "Choose Send a file and pick it from your Almira or this computer."], href: "/almira?view=REQUESTS" },
    { topic: "Tests", question: "Use old questions again", steps: ["Start a test. In step 2, choose Question bank.", "Search, tick the questions and add them."], href: "/exercises?screen=new-test" },
    { topic: "Classes", question: "Find students who are falling behind", steps: ["Open Student Care. Each student is listed with the reason.", "Open the report card, or choose Write to send a message."], href: "/student-care" },
    { topic: "Tools", question: "Use the board and write on web pages", steps: ["In the browser plugin open Board and choose Open the board. Paper for journals, ledgers and graphs is at the bottom.", "To mark a website, choose Write on this page. Esc closes it.", "In a live class click the plugin's icon, or press Alt+Shift+B (Option+Shift+B on a Mac).", "Save to Almira keeps all pages as one PDF."], href: "/apps" },
    { topic: "Tools", question: "Keep the browser plugin off a shared screen", steps: ["In a live class here it closes by itself and comes back when you leave.", "For Google Meet or Zoom in the browser, open More, then Settings in the plugin and tick the box.", "Before recording with another program, press Hide, or Alt+Shift+H (Option+Shift+H on a Mac)."], href: "/apps" },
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
