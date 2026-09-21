"use client";

import { cn } from "@/utils/cn";
import { cva, type VariantProps } from "class-variance-authority";
import {
  Input as AriaInput,
  type InputProps as AriaInputProps
} from "react-aria-components";

const inputStyles = cva(
  "bg-white peer max-w-full rounded-lg border px-4 py-2.5 text-[#11224E] placeholder:text-slate-400 focus:ring-2 disabled:border-slate-200 disabled:text-slate-300 disabled:placeholder:text-slate-300 disabled:cursor-not-allowed outline-none data-invalid:border-rose-400 data-invalid:ring-rose-200",
  {
    variants: {
      state: {
        default:
          "focus:border-[#F87B1B] focus:ring-[#F87B1B]/20 border-slate-200 data-invalid:border-rose-400 data-invalid:focus:ring-rose-200",
        error:
          "border-rose-400 focus:ring-rose-200",
        success:
          "border-emerald-400 focus:ring-emerald-200"
      }
    }
  }
);

export interface InputProps
  extends AriaInputProps, VariantProps<typeof inputStyles> {}

export function Input({
  state = "default",
  className,
  ...inputProps
}: InputProps) {
  return (
    <AriaInput
      className={cn(inputStyles({ state }), className)}
      {...inputProps}
    />
  );
}
