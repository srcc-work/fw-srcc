"use client";
import useSWR from "swr";

const getApiBaseUrl = () => process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001";

const fetcher = async (url: string) => {
  const res = await fetch(url);
  const data = await res.json();
  if (!data.success) throw new Error(data.error || "Failed to load options");
  return data;
};

export type OptionType = "subject" | "grade" | "board" | "language" | "degree" | "gradeRange" | "medium" | "timeSlot";

// Subject/grade/board/language dropdowns are DB-backed (admin-curated, see the admin
// Bundles tab) instead of hardcoded — this is the public read side used across every
// landing modal, kept in sync automatically via SWR.
//
// One shared /options/all call, not one /options/:type request per dropdown —
// a single demo-booking modal renders several of these at once (subject,
// grade, board, language, timeSlot...), which used to fire that many
// concurrent requests at scheduling-service. Every useOptionNames call uses
// the same SWR key, so SWR dedupes them into one request no matter how many
// dropdowns are on screen.
export function useOptionNames(type: OptionType) {
  const { data, isLoading } = useSWR(`${getApiBaseUrl()}/options/all`, fetcher);
  const names: string[] = (data?.options?.[type] || []).map((o: any) => o.name);
  return { names, isLoading };
}
