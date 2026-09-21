/**
 * Ocean Depth Design Tokens - Single Source of Truth
 * All colors, typography, spacing, and radii for the Flextudy platform.
 * Never hardcode these values anywhere else - always import from here.
 */

// ─── Color Palette ────────────────────────────────────────────────────────────
export const colors = {
  // Brand - SRCC palette (navy / orange / white), set 2026-09-06
  primary: "#11224E", // SRCC Navy - headings, active nav, brand
  secondary: "#F87B1B", // SRCC Orange - CTAs, highlights, secondary actions
  accent: "#FA9B4D", // Orange tint - hover states, badges (derived, adjust if given)

  // Surfaces
  surface: "#F4F6FB", // pale navy tint - page background
  surfaceCard: "#FFFFFF", // White - card background

  // Text
  textPrimary: "#11224E", // Navy - headings, body
  textMuted: "#5C6B85", // derived slate-navy - labels, captions, placeholders

  // Border
  border: "#D9DEEA", // pale navy tint

  // Semantic (unrelated to brand palette, kept as-is)
  success: "#059669", // Emerald-600
  warning: "#F59E0B", // Amber-500
  danger: "#E11D48", // Rose-600

  // Decorative accent - sparing use only, "human moment" touches (a live-now
  // indicator, a streak badge, one highlighted landing stat). Not semantic:
  // don't reach for this where success/warning/danger already fits. No dark
  // variant, same as success/warning/danger - used as-is in both modes.
  coral: "#FB7185", // Rose-400

  // Dark mode parallels
  dark: {
    surface: "#0A1836", // darker navy
    surfaceCard: "#11224E", // navy as card surface
    border: "#1D3163",
    textPrimary: "#F4F6FB",
    textMuted: "#9AA8C7",
    primary: "#F87B1B", // orange pops on dark navy
    secondary: "#FA9B4D",
  },
} as const;

// ─── Typography ───────────────────────────────────────────────────────────────
export const typography = {
  fontFamily: "Roboto, sans-serif", // SRCC: system font, Mantine default for Windows/Android
  weights: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
  // Exact spec from Mantine typography reference (2026-09-06): headings base
  // 16px, scale 1.250 (Major Third); text base 16px, scale 1.125 (Major
  // Second). Authoritative for new work. `scale`/`lineHeight` below are the
  // legacy project scale still wired into existing components - don't delete
  // until those call sites are migrated to headingsScale/textScale.
  headingsScale: {
    h6: { size: 12, lineHeight: 16 },
    h5: { size: 16, lineHeight: 20 },
    h4: { size: 18, lineHeight: 24 },
    h3: { size: 24, lineHeight: 32 },
    h2: { size: 32, lineHeight: 40 },
    h1: { size: 40, lineHeight: 48 },
  },
  textScale: {
    xxs: { size: 10, lineHeight: 12 },
    xs: { size: 12, lineHeight: 14 },
    sm: { size: 14, lineHeight: 16 },
    md: { size: 16, lineHeight: 18 },
    lg: { size: 18, lineHeight: 20 },
    xl: { size: 20, lineHeight: 24 },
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
  // key stays "ocean" so mantineTheme.ts's primaryColor wiring doesn't need
  // touching - values are the new SRCC navy scale, not actually ocean-themed
  ocean: [
    "#EEF1F8", // 0 - lightest
    "#D9DEEA", // 1
    "#B7C1DC", // 2
    "#8393BE", // 3
    "#4C5F96", // 4
    "#11224E", // 5 - primary (index 6 is Mantine "filled" default)
    "#11224E", // 6 - primary
    "#0D1B3E", // 7
    "#0A152F", // 8
    "#060D1E", // 9 - darkest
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

  // key stays "cyan", values are the new SRCC orange scale (secondary brand color)
  cyan: [
    "#FFF3E7",
    "#FEE0C2",
    "#FDC98D",
    "#FCAE57",
    "#FA9B4D",
    "#F87B1B",
    "#F87B1B",
    "#D9660F",
    "#B0530D",
    "#7A3A09",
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
