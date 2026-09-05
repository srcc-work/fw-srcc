// Subject/grade/board/language are now dynamic, DB-backed dropdowns (see
// components/OptionMultiSelect.tsx) — batch size stays a fixed enum, no DB table needed.

export const BATCH_SIZE_OPTIONS: { label: string; value: "solo" | "duo" | "squad"; maxStudents: number }[] = [
  { label: "Solo", value: "solo", maxStudents: 1 },
  { label: "Duo", value: "duo", maxStudents: 2 },
  { label: "Squad", value: "squad", maxStudents: 4 },
];
