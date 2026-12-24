// Resolves the Mantine-style "colorName.shade" / bare "colorName" tokens
// still used at every TrendChart/CompareChart call site (e.g. "ocean.6",
// "teal.6", "coral.5") to real hex, now that the charts render with plain
// recharts instead of @mantine/charts. "ocean"/"cyan"/"coral" are this
// project's own custom scales (see theme/tokens.ts's mantineColors); the
// rest are Mantine's own well-known default palette shades - kept here
// rather than re-added as a dependency just for their color values.
const SCALES: Record<string, string[]> = {
  ocean: ["#EEF1F8", "#D9DEEA", "#B7C1DC", "#8393BE", "#4C5F96", "#11224E", "#11224E", "#0D1B3E", "#0A152F", "#060D1E"],
  cyan: ["#FFF3E7", "#FEE0C2", "#FDC98D", "#FCAE57", "#FA9B4D", "#F87B1B", "#F87B1B", "#D9660F", "#B0530D", "#7A3A09"],
  coral: ["#FEF2F2", "#FEE2E2", "#FECACA", "#FCA5A5", "#F87171", "#EF4444", "#DC2626", "#DC2626", "#B91C1C", "#991B1B"],
  teal: ["#ECFDF5", "#D1FAE5", "#A7F3D0", "#6EE7B7", "#34D399", "#10B981", "#059669", "#059669", "#047857", "#065F46"],
  red: ["#FEF2F2", "#FEE2E2", "#FECACA", "#FCA5A5", "#F87171", "#EF4444", "#DC2626", "#DC2626", "#B91C1C", "#991B1B"],
  indigo: ["#F8FAFC", "#F1F5F9", "#E2E8F0", "#CBD5E1", "#94A3B8", "#64748B", "#475569", "#334155", "#1E293B", "#0F172A"],
  grape: ["#F8FAFC", "#F1F5F9", "#E2E8F0", "#CBD5E1", "#94A3B8", "#94A3B8", "#94A3B8", "#64748B", "#475569", "#334155"],
  yellow: ["#FFFBEB", "#FEF3C7", "#FDE68A", "#FCD34D", "#FBBF24", "#F59E0B", "#F59E0B", "#D97706", "#B45309", "#92400E"],
  gray: ["#f8f9fa", "#f1f3f5", "#e9ecef", "#dee2e6", "#ced4da", "#adb5bd", "#868e96", "#495057", "#343a40", "#212529"],
};

/** Navy cannot be seen on a dark card, so it follows the theme through a CSS variable. */
const themed = (hex: string) => (hex.toUpperCase() === "#11224E" ? "var(--chart-navy)" : hex);

export function resolveChartColor(token: string): string {
  if (token.startsWith("#")) return themed(token);
  const [name, shadeStr] = token.split(".");
  const shade = shadeStr ? Number(shadeStr) : 6;
  return themed(SCALES[name]?.[shade] ?? SCALES.ocean[6]);
}
