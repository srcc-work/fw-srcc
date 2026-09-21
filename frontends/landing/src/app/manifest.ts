import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: "SRCC | Coaching Institute",
        short_name: "SRCC",
        description: "Run your coaching institute's classes, recordings, scheduling, and fees from one place.",
        start_url: "/",
        display: "standalone",
        background_color: "#FFFFFF",
        theme_color: "#11224E",
        icons: [
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
            { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
        ],
    };
}
