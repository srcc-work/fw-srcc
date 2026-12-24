/** Public address of this site. Set NEXT_PUBLIC_SITE_URL once the real domain exists. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.srcc.example").replace(/\/$/, "");
