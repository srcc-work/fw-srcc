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
  coral: ["#FFF1F2", "#FFE4E6", "#FECDD3", "#FDA4AF", "#FB7185", "#F43F5E", "#E11D48", "#BE123C", "#9F1239", "#881337"],
  teal: ["#e6fcf5", "#c3fae8", "#96f2d7", "#63e6be", "#38d9a9", "#20c997", "#12b886", "#0ca678", "#099268", "#087f5b"],
  red: ["#fff5f5", "#ffe3e3", "#ffc9c9", "#ffa8a8", "#ff8787", "#ff6b6b", "#fa5252", "#f03e3e", "#e03131", "#c92a2a"],
  indigo: ["#edf2ff", "#dbe4ff", "#bac8ff", "#91a7ff", "#748ffc", "#5c7cfa", "#4c6ef5", "#4263eb", "#3b5bdb", "#364fc7"],
  grape: ["#f8f0fc", "#f3d9fa", "#eebefa", "#e599f7", "#da77f2", "#cc5de8", "#be4bdb", "#ae3ec9", "#9c36b5", "#862e9c"],
  yellow: ["#fff9db", "#fff3bf", "#ffec99", "#ffe066", "#ffd43b", "#fcc419", "#fab005", "#f08c00", "#e67700", "#e8590c"],
  gray: ["#f8f9fa", "#f1f3f5", "#e9ecef", "#dee2e6", "#ced4da", "#adb5bd", "#868e96", "#495057", "#343a40", "#212529"],
};

export function resolveChartColor(token: string): string {
  if (token.startsWith("#")) return token;
  const [name, shadeStr] = token.split(".");
  const shade = shadeStr ? Number(shadeStr) : 6;
  return SCALES[name]?.[shade] ?? SCALES.ocean[6];
}
