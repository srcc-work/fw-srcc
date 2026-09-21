import type { ComponentPropsWithoutRef } from "react";
import { Input as TgInput } from "@/components/tailgrids/core/input";

/** Shared text-input styling - every form field on the site (CTA phone
 * capture, contact form) uses this so inputs read as one system. Wraps
 * the real TailGrid Input (src/components/tailgrids/core/input.tsx,
 * installed via `npx @tailgrids/cli add input`, already recolored to
 * brand orange focus ring / navy text in that file). */
export function Input({ className = "", ...rest }: ComponentPropsWithoutRef<"input">) {
    return <TgInput className={`w-full ${className}`} {...rest} />;
}
