import { notFound } from "next/navigation";

/** Unknown addresses keep the menu around the "does not exist" page. */
export default function Missing() { notFound(); }
