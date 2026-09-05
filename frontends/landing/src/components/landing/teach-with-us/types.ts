export interface TeachWithUsFormValues {
    fullName: string;
    gender: string;
    qualification: string[];
    city: string;
    contact: string;
    teachingExperience: string;
    subjects: string[];
    gradeRange: string[];
    flexibleHours: boolean;
    preferredTimeSlots: string[];
    boards: string[];
    medium: string[];
    language: string[];
    address: string;
    email: string;
}

export const TEACH_STEP_FIELDS: (keyof TeachWithUsFormValues)[][] = [
    ["fullName", "contact"],
    ["subjects"],
    ["preferredTimeSlots"],
    ["email"],
];
