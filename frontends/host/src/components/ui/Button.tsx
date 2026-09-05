"use client";

import { Button as MantineButton, type ButtonProps } from "@mantine/core";
import { forwardRef } from "react";

export interface UiButtonProps extends ButtonProps, Omit<React.ComponentPropsWithoutRef<'button'>, keyof ButtonProps> {
    children: React.ReactNode;
}

/**
 * Thin Mantine Button wrapper applying Ocean Depth tokens by default.
 * Use variant="filled" (default), "outline", "subtle", "light".
 */
export const Button = forwardRef<HTMLButtonElement, UiButtonProps>(
    ({ children, ...props }, ref) => (
        <MantineButton ref={ref} {...props}>
            {children}
        </MantineButton>
    ),
);
Button.displayName = "Button";
