"use client";

import { Button as TgButton, type ButtonProps as TgButtonProps } from "@/components/tailgrids/core/button";

export type ButtonVariant = "filled" | "light" | "outline" | "subtle" | "default";

export interface UiButtonProps extends Omit<TgButtonProps, "color" | "variant" | "appearance" | "size" | "children"> {
    variant?: ButtonVariant;
    /** Brand token ("primary"/"var(--primary)"), "gray", "red", or "teal". */
    color?: string;
    loading?: boolean;
    leftSection?: React.ReactNode;
    fullWidth?: boolean;
    size?: "xs" | "sm" | "md" | "lg";
    children?: React.ReactNode;
}

/** Old (color, variant="filled"|"light"|"outline"|"subtle"|"default") API -> real
 * TailGrid Button's (variant="primary"|"danger"|"success"|"ghost", appearance="fill"|"outline").
 * "light"/"subtle"/"default" all map to ghost - the old "light" variant was a
 * tint-bg + matching-text pill, which is exactly the banned duotone pattern;
 * ghost (no fill, text-only) is the compliant equivalent. */
function resolveVariant(color: string | undefined, uiVariant: ButtonVariant): { variant: TgButtonProps["variant"]; appearance: TgButtonProps["appearance"] } {
    const tone = color === "red" ? "danger" : color === "teal" ? "success" : "primary";
    if (uiVariant === "outline") return { variant: tone, appearance: "outline" };
    if (uiVariant === "filled") return { variant: tone, appearance: "fill" };
    return { variant: "ghost", appearance: "fill" };
}

/**
 * Real TailGrid Button (react-aria-components + cva), recolored to brand
 * tokens in globals.css. Wrapper keeps the old prop surface (variant/color/
 * loading/leftSection/fullWidth) so existing call sites don't need touching.
 */
export function Button({ children, variant = "filled", color, loading, leftSection, fullWidth, size = "md", disabled, className = "", ...props }: UiButtonProps) {
    const { variant: tgVariant, appearance } = resolveVariant(color, variant);
    return (
        <TgButton
            variant={tgVariant}
            appearance={appearance}
            size={size}
            disabled={disabled || loading}
            pending={loading}
            className={`${fullWidth ? "w-full" : ""} ${className}`}
            {...props}
        >
            {loading ? (
                <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" />
            ) : (
                leftSection && <span className="shrink-0 inline-flex">{leftSection}</span>
            )}
            {children}
        </TgButton>
    );
}
