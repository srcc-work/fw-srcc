import { createTheme, type MantineThemeOverride } from '@mantine/core';
import { colors, typography, radii, mantineColors } from './tokens';

export const mantineTheme: MantineThemeOverride = createTheme({
  // ── Typography ──────────────────────────────────────────────────────────────
  fontFamily: typography.fontFamily,
  fontFamilyMonospace: 'JetBrains Mono, Fira Code, monospace',
  headings: {
    fontFamily: typography.fontFamily,
    fontWeight: String(typography.weights.semibold),
    sizes: {
      h1: { fontSize: `${typography.scale['3xl']}px`, lineHeight: String(typography.lineHeight.heading) },
      h2: { fontSize: `${typography.scale['2xl']}px`, lineHeight: String(typography.lineHeight.heading) },
      h3: { fontSize: `${typography.scale.xl}px`,  lineHeight: String(typography.lineHeight.heading) },
      h4: { fontSize: `${typography.scale.lg}px`,  lineHeight: String(typography.lineHeight.heading) },
      h5: { fontSize: `${typography.scale.base}px`, lineHeight: String(typography.lineHeight.heading) },
      h6: { fontSize: `${typography.scale.sm}px`,  lineHeight: String(typography.lineHeight.heading) },
    },
  },

  // ── Colors ──────────────────────────────────────────────────────────────────
  primaryColor: 'ocean',
  primaryShade: { light: 6, dark: 4 },
  colors: {
    ocean: mantineColors.ocean,
    cyan:  mantineColors.cyan,
    coral: mantineColors.coral,
  },

  // ── Border Radius ────────────────────────────────────────────────────────────
  defaultRadius: 'md',
  radius: {
    xs: radii.sm,
    sm: radii.sm,
    md: radii.md,
    lg: radii.lg,
    xl: radii.xl,
  },

  // ── Spacing ──────────────────────────────────────────────────────────────────
  spacing: {
    xs:  '8px',
    sm:  '12px',
    md:  '16px',
    lg:  '24px',
    xl:  '32px',
  },

  // ── Component Overrides ──────────────────────────────────────────────────────
  components: {
    Button: {
      defaultProps: { radius: 'md' },
      styles: {
        root: {
          fontWeight: String(typography.weights.medium),
          fontFamily: typography.fontFamily,
          transition: '150ms ease',
          letterSpacing: typography.letterSpacing.ui,
        },
      },
    },
    Card: {
      defaultProps: { radius: 'lg', withBorder: true },
      styles: {
        root: {
          backgroundColor: colors.surfaceCard,
          borderColor: colors.border,
          transition: 'border-color 150ms ease, box-shadow 150ms ease',
        },
      },
    },
    Input: {
      styles: {
        input: {
          fontFamily: typography.fontFamily,
          borderColor: colors.border,
          borderRadius: radii.md,
        },
      },
    },
    TextInput: {
      styles: {
        input: {
          fontFamily: typography.fontFamily,
          borderColor: colors.border,
        },
      },
    },
    Select: {
      styles: {
        input: {
          fontFamily: typography.fontFamily,
          borderColor: colors.border,
        },
      },
    },
    Badge: {
      defaultProps: { radius: 'sm' },
    },
    Modal: {
      defaultProps: { radius: 'lg', centered: true },
    },
    Notification: {
      defaultProps: { radius: 'md' },
    },
    NavLink: {
      styles: {
        root: {
          borderRadius: radii.md,
          fontFamily: typography.fontFamily,
          fontWeight: String(typography.weights.medium),
          transition: '150ms ease',
        },
      },
    },
    Text: {
      styles: {
        root: {
          fontFamily: typography.fontFamily,
        },
      },
    },
    Title: {
      styles: {
        root: {
          fontFamily: typography.fontFamily,
        },
      },
    },
    Paper: {
      defaultProps: { radius: 'lg', withBorder: true },
    },
    Skeleton: {
      defaultProps: { radius: 'md' },
    },
    Progress: {
      defaultProps: { radius: 'xl' },
    },
    Tooltip: {
      defaultProps: { radius: 'md' },
    },
    Popover: {
      defaultProps: { radius: 'lg' },
    },
    Menu: {
      defaultProps: { radius: 'md' },
    },
    Tabs: {
      styles: {
        tab: {
          fontFamily: typography.fontFamily,
          fontWeight: String(typography.weights.medium),
        },
      },
    },
  },

  // ── Other ────────────────────────────────────────────────────────────────────
  cursorType: 'pointer',
  focusRing: 'auto',
});
