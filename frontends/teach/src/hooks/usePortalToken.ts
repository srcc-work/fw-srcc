"use client";
import { useTeacher } from "@/modules/teacher/TeacherContext";

/** The only part of the shared screens (components/workspace) that differs per portal. */
export const PORTAL = "TEACHER" as "ADMIN" | "TEACHER" | "STUDENT";
export const usePortalToken = (): string => useTeacher().session?.access_token || "";
