/**
 * Ocean Depth Design Tokens — Single Source of Truth
 * All colors, typography, spacing, and radii for the Flextudy platform.
 * Never hardcode these values anywhere else — always import from here.
 */

// ─── Color Palette ────────────────────────────────────────────────────────────
export const colors = {
  // Brand
  primary: "#0369A1", // Ocean Blue — CTAs, active nav, brand
  secondary: "#06B6D4", // Cyan — progress, charts, secondary actions
  accent: "#38BDF8", // Sky — highlights, hover states, badges

  // Surfaces
  surface: "#F0F9FF", // Sky-50 — page background
  surfaceCard: "#FFFFFF", // White — card background

  // Text
  textPrimary: "#0C2D48", // Navy — headings, body
  textMuted: "#64748B", // Slate-500 — labels, captions, placeholders

  // Border
  border: "#BAE6FD", // Sky-200

  // Semantic
  success: "#059669", // Emerald-600
  warning: "#F59E0B", // Amber-500
  danger: "#E11D48", // Rose-600

  // Decorative accent — sparing use only, "human moment" touches (a live-now
  // indicator, a streak badge, one highlighted landing stat). Not semantic:
  // don't reach for this where success/warning/danger already fits. No dark
  // variant, same as success/warning/danger — used as-is in both modes.
  coral: "#FB7185", // Rose-400

  // Dark mode parallels
  dark: {
    surface: "#0C1A27",
    surfaceCard: "#112233",
    border: "#1E3A4F",
    textPrimary: "#E0F2FE",
    textMuted: "#7FAECC",
    primary: "#38BDF8",
    secondary: "#22D3EE",
  },
} as const;

// ─── Typography ───────────────────────────────────────────────────────────────
export const typography = {
  fontFamily: "Poppins, sans-serif",
  weights: {
    regular: 400,
    medium: 500,
    semibold: 600,
  },
  scale: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 22,
    "2xl": 28,
    "3xl": 36,
  },
  lineHeight: {
    heading: 1.3,
    body: 1.7,
  },
  letterSpacing: {
    ui: "0.01em",
  },
} as const;

// ─── Spacing (4px base rhythm) ────────────────────────────────────────────────
export const spacing = {
  1: "4px",
  2: "8px",
  3: "12px",
  4: "16px",
  5: "20px",
  6: "24px",
  8: "32px",
  10: "40px",
  12: "48px",
} as const;

// ─── Border Radius ────────────────────────────────────────────────────────────
export const radii = {
  sm: "6px",
  md: "10px",
  lg: "14px",
  xl: "20px",
} as const;

// ─── Component Standards ──────────────────────────────────────────────────────
export const components = {
  button: {
    heightMd: "36px",
    heightLg: "44px",
    radius: radii.md,
    transition: "150ms ease",
  },
  card: {
    background: colors.surfaceCard,
    border: `1px solid ${colors.border}`,
    radius: radii.lg,
    padding: `${spacing[5]} ${spacing[6]}`,
  },
  sidebar: {
    widthOpen: "240px",
    widthCollapsed: "60px",
    transition: "200ms ease",
  },
} as const;

// ─── Animation Presets ────────────────────────────────────────────────────────
export const animation = {
  pageTransition: {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -4 },
    transition: { duration: 0.2, ease: "easeOut" },
  },
  sidebarSpring: { type: "spring", stiffness: 180, damping: 24 },
  cardHover: "scale(1.012)",
} as const;

// ─── Mantine color scale helper ───────────────────────────────────────────────
// Mantine requires a 10-shade array per color.
// We derive a full scale from our brand color.
export const mantineColors = {
  ocean: [
    "#E0F2FE", // 0 - lightest
    "#BAE6FD", // 1
    "#7DD3FC", // 2
    "#38BDF8", // 3 - accent
    "#0EA5E9", // 4
    "#0369A1", // 5 - primary (index 6 is Mantine"filled"default)
    "#0369A1", // 6 - primary
    "#075985", // 7
    "#0C4A6E", // 8
    "#0C2D48", // 9 - darkest / text-primary
  ] as [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ],

  cyan: [
    "#ECFEFF",
    "#CFFAFE",
    "#A5F3FC",
    "#67E8F9",
    "#22D3EE",
    "#06B6D4",
    "#06B6D4",
    "#0E7490",
    "#155E75",
    "#164E63",
  ] as [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ],

  coral: [
    "#FFF1F2", // 0 - lightest
    "#FFE4E6", // 1
    "#FECDD3", // 2
    "#FDA4AF", // 3
    "#FB7185", // 4 - coral accent
    "#F43F5E", // 5
    "#E11D48", // 6
    "#BE123C", // 7
    "#9F1239", // 8
    "#881337", // 9 - darkest
  ] as [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ],
} as const;
