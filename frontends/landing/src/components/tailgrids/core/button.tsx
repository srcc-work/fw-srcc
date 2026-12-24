"use client";

import { cn } from "@/utils/cn";
import { cva, VariantProps } from "class-variance-authority";
import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps
} from "react-aria-components";

export const buttonStyles = cva(
  "flex items-center justify-center gap-3 rounded-lg font-medium transition focus:ring-2 disabled:pointer-events-none [&>svg]:text-current outline-none",
  {
    variants: {
      variant: {
        primary: "",
        danger: "",
        success: "",
        ghost: ""
      },
      appearance: {
        fill: "",
        outline: ""
      },
      iconOnly: {
        true: "",
        false: ""
      },
      size: {
        xs: "text-xs [&>svg]:size-5",
        sm: "text-sm [&>svg]:size-5",
        md: "text-sm [&>svg]:size-6",
        lg: "text-base [&>svg]:size-6"
      }
    },
    compoundVariants: [
      {
        variant: ["primary", "danger", "success"],
        appearance: "fill",
        className:
          "text-white disabled:bg-slate-200 disabled:text-slate-400"
      },
      {
        variant: ["primary", "danger", "success"],
        appearance: "outline",
        // Disabled styles
        className:
          "disabled:bg-slate-50 border disabled:border-slate-200 disabled:text-slate-400"
      },
      {
        variant: "primary",
        appearance: "fill",
        className:
          "press press-orange focus:ring-[#F87B1B]/30 bg-[#F87B1B] hover:bg-[#d96a15] text-white"
      },
      {
        variant: "primary",
        appearance: "outline",
        className:
          "press press-line border-slate-200 bg-white text-[#11224E] hover:bg-slate-50 hover:text-[#11224E] focus:ring-[#F87B1B]/20"
      },
      {
        variant: "danger",
        appearance: "fill",
        className:
          "bg-red-600 hover:bg-red-700 focus:ring-red-300 text-white"
      },
      {
        variant: "danger",
        appearance: "outline",
        className:
          "border-red-200 bg-white text-red-600 hover:bg-red-50 hover:text-red-700 focus:ring-red-200"
      },
      {
        variant: "success",
        appearance: "fill",
        className:
          "bg-emerald-600 hover:bg-emerald-700 focus:ring-emerald-300 text-white"
      },
      {
        variant: "success",
        appearance: "outline",
        className:
          "border-emerald-200 bg-white text-emerald-600 hover:bg-emerald-50 focus:ring-emerald-200"
      },
      {
        variant: "ghost",
        className:
          "focus:ring-[#F87B1B]/30 text-[#11224E] hover:bg-slate-100 hover:text-[#11224E] focus:ring-2"
      },
      {
        iconOnly: true,
        size: "xs",
        className: "size-8"
      },
      {
        iconOnly: true,
        size: "sm",
        className: "size-10"
      },
      {
        iconOnly: false,
        size: "xs",
        className: "px-3 py-1.5"
      },
      {
        iconOnly: false,
        size: "sm",
        className: "px-3.5 py-2"
      },
      {
        iconOnly: true,
        size: "md",
        className: "size-11"
      },
      {
        iconOnly: false,
        size: "md",
        className: "px-4 py-2.5"
      },
      {
        iconOnly: true,
        size: "lg",
        className: "size-12"
      },
      {
        iconOnly: false,
        size: "lg",
        className: "px-5 py-3"
      }
    ],
    defaultVariants: {
      variant: "primary",
      appearance: "fill",
      iconOnly: false,
      size: "md"
    }
  }
);

export interface ButtonProps
  extends
    Omit<AriaButtonProps, "isDisabled" | "isPending">,
    VariantProps<typeof buttonStyles> {
  disabled?: boolean;
  pending?: boolean;
  readOnly?: boolean;
}

export function Button({
  variant,
  appearance,
  iconOnly,
  size,
  children,
  className,
  disabled,
  pending,
  ...props
}: ButtonProps) {
  return (
    <AriaButton
      className={cn(
        buttonStyles({
          variant,
          appearance,
          iconOnly,
          size
        }),
        className
      )}
      isDisabled={disabled}
      isPending={pending}
      {...props}
    >
      {children}
    </AriaButton>
  );
}
