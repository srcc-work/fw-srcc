"use client";
import { ErrorScreen } from "@/components/workspace/ErrorScreens";

export default function DashboardError(props: { error: Error; reset: () => void }) { return <ErrorScreen {...props} />; }
