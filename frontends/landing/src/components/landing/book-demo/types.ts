export interface BookDemoFormValues {
    fullName: string;
    gender: string;
    grade: string;
    city: string;
    studentContact: string;
    parentName: string;
    parentPhone: string;
    subjects: string[];
    demoTimeSlot: string;
    boardPreferred: string;
    email: string;
    password: string;
}

export const BOOK_DEMO_STEP_FIELDS: (keyof BookDemoFormValues)[][] = [
    ["fullName", "grade", "studentContact"],
    ["parentName", "parentPhone"],
    ["subjects"],
    ["email", "password"],
];
