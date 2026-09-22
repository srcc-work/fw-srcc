"use client";

import { motion } from "motion/react";
import Image from "next/image";
import mascotArt from "@public/illustrations/login-mascot-minimal.png";

/**
 * SRCC login mascot - the Stitch-approved minimalist flat illustration (a
 * parrot perched calmly on a hardbound book), matching the "SRCC -
 * Institutional Sign In" screen. Motion is a slow idle lift only, no
 * bounce/spring choreography.
 */
export default function LoginMascot() {
    return (
        <motion.div
            className="relative w-72 h-72 lg:w-96 lg:h-96 flex items-center justify-center rounded-3xl bg-[#F4F6FB] dark:bg-[#11224E] shadow-sm border border-[#D9DEEA] dark:border-transparent p-8"
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        >
            <Image
                src={mascotArt}
                alt="SRCC academic mascot - a parrot perched calmly on a hardbound book"
                className="max-w-full max-h-full object-contain"
                placeholder="blur"
                priority
            />
        </motion.div>
    );
}
