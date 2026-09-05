"use client";

import styles from "./GradientMesh.module.css";

interface GradientMeshProps {
    /** "hero" is larger/more saturated, "subtle" is a quieter variant for
     * secondary sections (CTA, forms) so the whole page doesn't compete. */
    variant?: "hero" | "subtle";
    className?: string;
}

/**
 * Soft, static radial-gradient glow in the brand palette, sitting behind page
 * content. No animation — v10 dropped the earlier drifting/blur-heavy
 * version, which read as the same "ambient blob" pattern explicitly rejected
 * elsewhere in the platform (see design.md's motion rules). This is the
 * static-corner-glow treatment, scaled up for a hero/section moment instead
 * of a full page background.
 */
export function GradientMesh({ variant = "hero", className }: GradientMeshProps) {
    return (
        <div
            aria-hidden
            className={`${styles.mesh} ${variant === "subtle" ? styles.subtle : ""} ${className || ""}`}
        >
            <div className={`${styles.blob} ${styles.blobOne}`} />
            <div className={`${styles.blob} ${styles.blobTwo}`} />
            <div className={`${styles.blob} ${styles.blobThree}`} />
        </div>
    );
}
