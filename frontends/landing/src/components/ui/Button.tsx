import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { buttonStyles } from "@/components/tailgrids/core/button";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

// Real TailGrid buttonStyles() cva engine (src/components/tailgrids/core/button.tsx,
// installed via `npx @tailgrids/cli add button`, recolored to brand tokens in that
// file directly) drives every variant's classes below - this wrapper only maps the
// old variant names dozens of call sites already use onto Tg's variant/appearance
// pairs, and stays a plain <button>/<a> (not react-aria's <Button>) because RAC's
// Button explicitly omits `onClick` from its prop type (Aria-only `onPress`), and
// rewriting every onClick call site across the site was out of scope for this pass.
const VARIANT_TO_TG: Record<ButtonVariant, { variant: "primary" | "ghost"; appearance: "fill" | "outline" }> = {
    primary: { variant: "primary", appearance: "fill" },
    secondary: { variant: "primary", appearance: "fill" },
    outline: { variant: "primary", appearance: "outline" },
    ghost: { variant: "ghost", appearance: "fill" },
};

// Tg's own "primary" fill is orange - "secondary" here means solid navy, which Tg's
// button.tsx doesn't define as its own color, so it's layered on via className.
const SECONDARY_OVERRIDE =
    "!bg-[#11224E] !text-white hover:!bg-[#0c1a3d] !shadow-sm !shadow-slate-900/10 focus:!ring-[#11224E]/30";

const SIZE_TO_TG: Record<ButtonSize, "sm" | "md" | "lg"> = { sm: "sm", md: "md", lg: "lg" };

interface ButtonOwnProps {
    variant?: ButtonVariant;
    size?: ButtonSize;
    icon?: ReactNode;
    iconPosition?: "left" | "right";
    className?: string;
    children: ReactNode;
}

/** CTA button used everywhere across the redesigned site - one visual
 * system, `href` renders an `<a>` (same-app anchors, cross-app portal
 * links like teach./class. all go through a real `<a>`, not Next `<Link>`,
 * since most of this app's CTAs point at a different Next app entirely),
 * omitting it renders a real `<button>`. */
export function Button({
    variant = "primary",
    size = "md",
    icon,
    iconPosition = "right",
    className = "",
    children,
    href,
    ...rest
}: ButtonOwnProps &
    (
        | ({ href: string } & Omit<ComponentPropsWithoutRef<"a">, keyof ButtonOwnProps>)
        | ({ href?: undefined } & Omit<ComponentPropsWithoutRef<"button">, keyof ButtonOwnProps>)
    )) {
    const { variant: tgVariant, appearance } = VARIANT_TO_TG[variant];
    const classes = `${buttonStyles({ variant: tgVariant, appearance, size: SIZE_TO_TG[size] })} rounded-xl ${
        variant === "secondary" ? SECONDARY_OVERRIDE : ""
    } ${className}`;
    const content = (
        <>
            {icon && iconPosition === "left" && (
                <span className="shrink-0 [&>svg]:w-[1.15em] [&>svg]:h-[1.15em]">{icon}</span>
            )}
            <span>{children}</span>
            {icon && iconPosition === "right" && (
                <span className="shrink-0 [&>svg]:w-[1.15em] [&>svg]:h-[1.15em]">{icon}</span>
            )}
        </>
    );

    if (href) {
        return (
            <a href={href} className={classes} {...(rest as ComponentPropsWithoutRef<"a">)}>
                {content}
            </a>
        );
    }

    return (
        <button className={classes} {...(rest as ComponentPropsWithoutRef<"button">)}>
            {content}
        </button>
    );
}
