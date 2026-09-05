"use client";

import { useEffect } from "react";
import { useMantineColorScheme } from "@mantine/core";

export default function TailwindThemeSync() {
    const { colorScheme } = useMantineColorScheme();

    useEffect(() => {
        if (colorScheme === "dark") {
            document.documentElement.classList.add("dark");
        } else {
            document.documentElement.classList.remove("dark");
        }
    }, [colorScheme]);

    return null;
}
