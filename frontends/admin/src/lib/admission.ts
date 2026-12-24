export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export const EMPTY_ADMISSION = {
    dateOfBirth: "", bloodGroup: "", schoolName: "", courseName: "", academicSessionId: "", address: "", city: "", pincode: "",
    fatherName: "", fatherPhone: "", fatherEmail: "", fatherOccupation: "",
    motherName: "", motherPhone: "", motherEmail: "", motherOccupation: "",
    emergencyContactName: "", emergencyContactPhone: "", referredByName: "",
};
export type AdmissionForm = typeof EMPTY_ADMISSION;

/** Server profile (nulls, extra columns) to form strings. */
export const toAdmissionForm = (p: Record<string, any> | null | undefined): AdmissionForm =>
    Object.fromEntries(Object.keys(EMPTY_ADMISSION).map((k) => [k, p?.[k] ?? ""])) as AdmissionForm;
