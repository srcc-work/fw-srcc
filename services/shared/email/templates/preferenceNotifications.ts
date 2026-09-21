// Notification/email message bodies for the preference/batch/enrollment
// pipeline (scheduling-service/src/preferenceControllers.ts).

export function newTutoringRequest(requesterName: string, requestType: "demo" | string, subjects: string[], grade: string): string {
  return `${requesterName} requested ${requestType === "demo" ? "a demo" : "a full batch"} for ${subjects.join(", ")} (${grade}).`;
}

export function newBundlePurchase(purchaserLabel: string, bundleName: string, batchSizePreference: string): string {
  return `${purchaserLabel} purchased "${bundleName}" (${batchSizePreference}) - pending approval.`;
}

export function studentSlotAdded(studentName: string, subject: string): string {
  return `${studentName} added ${subject} to their tutoring request.`;
}

export function batchAssignedToTeacher(batchName: string, studentCount: number): string {
  return `You've been assigned "${batchName}" with ${studentCount} student(s).`;
}

export function batchAssignedToStudent(batchName: string, subjects: string[], grades: string[]): string {
  return `You've been added to "${batchName}" (${subjects.join(", ")}, ${grades.join(", ")}). Check your schedule for class timings.`;
}

export function newBatchCreatedForTeacher(batchName: string, studentCount: number): string {
  return `You've been assigned a new batch "${batchName}" with ${studentCount} student(s).`;
}

export function batchUpdatedForStudent(batchName: string): string {
  return `"${batchName}" has been updated - check your schedule for the latest class timings.`;
}

export function batchUpdatedForTeacher(batchName: string, studentCount: number): string {
  return `"${batchName}" has been updated - you're assigned with ${studentCount} student(s).`;
}

export function classUpdated(classTitle: string, wasRescheduled: boolean): string {
  return `"${classTitle}" was ${wasRescheduled ? "rescheduled" : "reassigned to a different teacher"} - check your schedule.`;
}

export function batchChangeRequested(requesterName: string, targetBundleName: string, size: string): string {
  return `${requesterName} requested to switch to "${targetBundleName}" (${size}).`;
}

export function batchChangeReviewed(subject: string, status: string): string {
  return `Your request to switch to "${subject}" was ${status}.`;
}
