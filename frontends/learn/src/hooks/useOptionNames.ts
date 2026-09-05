"use client";
import useSWR from "swr";
import { getApiBaseUrl } from "@/lib/portal";

const fetcher = async (url: string) => {
  const res = await fetch(url);
  const data = await res.json();
  if (!data.success) throw new Error(data.error || "Failed to load options");
  return data;
};

export type OptionType = "subject" | "grade" | "board" | "language" | "timeSlot";

// Subject/grade/board/language dropdowns are DB-backed (admin-curated, see the admin
// Bundles tab) instead of hardcoded — same public GET /options/all used by `landing`.
//
// One shared call, not one /options/:type request per dropdown — a form like
// RequestModal renders several of these at once, which used to fire that
// many concurrent requests at scheduling-service. Every useOptionNames call
// uses the same SWR key, so SWR dedupes them into one request regardless of
// how many dropdowns are on screen.
export function useOptionNames(type: OptionType) {
  const { data, isLoading } = useSWR(`${getApiBaseUrl()}/options/all`, fetcher);
  const names: string[] = (data?.options?.[type] || []).map((o: any) => o.name);
  return { names, isLoading };
}
