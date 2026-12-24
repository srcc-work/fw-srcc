"use client";
import { useStudent } from "@/modules/student/StudentContext";

/** The only part of the shared screens (components/workspace) that differs per portal. */
export const PORTAL = "STUDENT" as "ADMIN" | "TEACHER" | "STUDENT";
export const usePortalToken = (): string => useStudent().session?.access_token || "";
