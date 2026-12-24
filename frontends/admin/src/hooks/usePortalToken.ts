"use client";
import { useAdmin } from "@/modules/admin/AdminContext";

/** The only part of the shared screens (components/workspace) that differs per portal. */
export const PORTAL = "ADMIN" as "ADMIN" | "TEACHER" | "STUDENT";
export const usePortalToken = (): string => useAdmin().session?.access_token || "";
