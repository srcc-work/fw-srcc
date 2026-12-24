export interface HelpArticle { topic: string; question: string; steps: string[]; href?: string; linkLabel?: string }
export const HELP: HelpArticle[] = [
    { topic: "Classes", question: "Join an online class", steps: ["Open Timetable, or use the button on your dashboard.", "Allow the microphone when the browser asks.", "If the class has not started yet, wait on the page. It opens by itself."], href: "/schedule" },
    { topic: "Classes", question: "Watch a class I missed", steps: ["Open Recordings.", "Find the class by subject or date and press play."], href: "/workflows/catch-up" },
    { topic: "Classes", question: "Move to another batch", steps: ["Open My Batches and choose Change batch.", "Pick the batch you want and say why.", "The office answers and you are told."], href: "/batches" },
    { topic: "Study", question: "Ask a doubt", steps: ["Open Doubt Desk and choose the subject.", "Write the question. You can add a photo of your work.", "Your teacher's answer appears there, and in your notifications."], href: "/doubts?screen=ask" },
    { topic: "Study", question: "Plan my study", steps: ["Open Study Plan and choose Add to plan.", "Choose Start to study with the timer. The minutes are added for you.", "Tick it when it is done."], href: "/study-plan?screen=study.new" },
    { topic: "Study", question: "See my report card", steps: ["Open Report Card and choose the period.", "It shows attendance, marks, homework and the topics to work on. You can print it."], href: "/report-card" },
    { topic: "Study", question: "Take a test", steps: ["Open Exercises and choose the test.", "Your answers are saved while you work.", "Send it before the time ends. The result shows topics to work on."], href: "/exercises" },
    { topic: "Study", question: "Hand in homework", steps: ["Open Assignments and choose the homework.", "Attach your file or photo and send it."], href: "/assignments" },
    { topic: "Fees", question: "Pay my fees", steps: ["Open Fees to see what is due and when.", "Choose Pay for the installment and follow the steps.", "The receipt appears on the same page."], href: "/fees" },
    { topic: "Fees", question: "Save on fees with a referral", steps: ["Open Referral and share your code.", "When your friend joins and pays, the reward comes off your next fee."], href: "/referral" },
    { topic: "Office", question: "Reserve a library book or a study seat", steps: ["Open Library.", "Ask for a book, or choose Ask for a seat, then a time slot and a free seat.", "The office confirms it. Pay for a seat at the office."], href: "/library" },
    { topic: "Office", question: "Get updates on WhatsApp", steps: ["Open your profile.", "Enter your number under WhatsApp and allow messages.", "Reply STOP at any time to end them."], href: "/profile" },
];

/** Keys come from GET /getting-started, which decides whether each one is done. */
export const FIRST_STEPS: Record<string, { label: string; href: string }> = {
    batch: { label: "Join a batch", href: "/batches" },
    details: { label: "Fill in your details", href: "/profile" },
    test: { label: "Take a first test", href: "/exercises" },
    doubt: { label: "Ask a doubt", href: "/doubts?screen=ask" },
    idea: { label: "Share an idea", href: "/ideas?screen=idea.new" },
};

export const HELP_CONTACT = {"example": "fees, doubt or recording", "text": "Still stuck?", "href": "/chat", "linkLabel": "Write to the office"};
