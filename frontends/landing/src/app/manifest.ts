import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: "Flextudy | Live Online Tutoring",
        short_name: "Flextudy",
        description: "Live 1:1 and group online tutoring with real teachers.",
        start_url: "/",
        display: "standalone",
        background_color: "#F0F9FF",
        theme_color: "#0369A1",
        icons: [
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
            { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
        ],
    };
}
