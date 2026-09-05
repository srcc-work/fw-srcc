import Link from "next/link";
import {
    IconVideo,
    IconPlayerPlay,
    IconCalendarEvent,
    IconExternalLink,
    IconClock,
    IconLoader2,
    IconTrash,
} from "@tabler/icons-react";
const Video = (p: any) => <IconVideo {...p} />;
const MonitorPlay = (p: any) => <IconPlayerPlay {...p} />;
const CalendarDays = (p: any) => <IconCalendarEvent {...p} />;
const ExternalLink = (p: any) => <IconExternalLink {...p} />;
const Clock = (p: any) => <IconClock {...p} />;
const Loader2 = (p: any) => <IconLoader2 {...p} />;
const Trash2 = (p: any) => <IconTrash {...p} />;
import React from "react";
import { Badge, Button, Text, Group, ActionIcon, Stack } from "@mantine/core";
import { colors } from "@/theme/tokens";
import { useTheme } from "next-themes";

interface ClassListProps {
    classes: any[];
    activeTab: "live" | "recordings";
    joiningClass: string | null;
    handleJoinClass: (id: string) => void;
    handleDeleteClass?: (id: string) => void;
}

export default function ClassList({
    classes,
    activeTab,
    joiningClass,
    handleJoinClass,
    handleDeleteClass,
}: ClassListProps) {
    const { theme } = useTheme();
    const isDark = theme === "dark";
    const tColors = isDark ? colors.dark : colors;

    return (
        <main className="max-w-6xl mx-auto pt-24">
            <div className="flex gap-4 mb-8">
                <Link
                    href="/"
                    className={`px-6 py-3 rounded-2xl font-semibold transition-all flex items-center gap-2 ${activeTab === "live" ? "bg-sky-600 text-white shadow-md" : "bg-white dark:bg-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700"}`}
                >
                    <Video size={18} /> Live Classes
                </Link>
                <Link
                    href="/recordings"
                    className={`px-6 py-3 rounded-2xl font-semibold transition-all flex items-center gap-2 ${activeTab === "recordings" ? "bg-indigo-600 text-white shadow-md" : "bg-white dark:bg-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700"}`}
                >
                    <MonitorPlay size={18} /> Recordings
                </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {activeTab === "live" &&
                    classes
                        .filter(
                            (c) =>
                                c.status === "ACTIVE" ||
                                c.status === "APPROVED" ||
                                c.status === "PENDING",
                        )
                        .map((cls) => (
                            <div
                                key={cls.id}
                                style={
                                    {
                                        "--card-bg": tColors.surfaceCard,
                                        "--card-border": tColors.border,
                                    } as React.CSSProperties
                                }
                                className="flex flex-col bg-[var(--card-bg)] border-[var(--card-border)] border hover:shadow-md transition-shadow p-6 rounded-xl shadow-sm h-full"
                            >
                                <div className="flex justify-between items-start mb-4">
                                    <Badge
                                        color={
                                            cls.status === "ACTIVE"
                                                ? "green"
                                                : "sky"
                                        }
                                        variant="light"
                                        radius="xl"
                                    >
                                        {cls.status}
                                    </Badge>
                                    <CalendarDays
                                        size={18}
                                        className="text-slate-400"
                                    />
                                </div>
                                <h3 className="text-xl font-bold mb-2">
                                    {cls.title}
                                </h3>
                                <p className="text-slate-500 dark:text-slate-400 text-sm mb-6 flex-grow">
                                    Scheduled for:{" "}
                                    {new Date(
                                        cls.scheduled_for,
                                    ).toLocaleString()}
                                </p>
                                <Button
                                    onClick={() => handleJoinClass(cls.id)}
                                    loading={joiningClass === cls.id}
                                    fullWidth
                                    size="md"
                                    radius="md"
                                    variant="light"
                                    color="ocean"
                                    leftSection={<Video size={18} />}
                                >
                                    Join Class
                                </Button>
                            </div>
                        ))}

                {activeTab === "recordings" &&
                    classes
                        .filter(
                            (c) =>
                                c.recording_url ||
                                c.hasWhiteboardEvents ||
                                c.status === "COMPLETED" ||
                                c.status === "ENDED" ||
                                c.status === "ACTIVE",
                        )
                        .map((cls) => (
                            <div
                                key={cls.id}
                                style={
                                    {
                                        "--card-bg": tColors.surfaceCard,
                                        "--card-border": tColors.border,
                                    } as React.CSSProperties
                                }
                                className="flex flex-col bg-[var(--card-bg)] border-[var(--card-border)] border hover:shadow-md transition-shadow p-6 rounded-xl shadow-sm h-full"
                            >
                                <div className="flex justify-between items-start mb-4">
                                    <Badge
                                        color={
                                            cls.recording_url
                                                ? "indigo"
                                                : "teal"
                                        }
                                        variant="light"
                                        radius="xl"
                                    >
                                        {cls.recording_url
                                            ? "VIDEO + SYNC"
                                            : "INTERACTIVE SYNC"}
                                    </Badge>
                                    <div className="flex items-center gap-2">
                                        {handleDeleteClass && (
                                            <button
                                                onClick={() =>
                                                    handleDeleteClass(cls.id)
                                                }
                                                className="text-red-400 hover:text-red-600 transition-colors bg-red-50 hover:bg-red-100 p-1.5 rounded-lg"
                                                title="Delete Recording"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        )}
                                        <MonitorPlay
                                            size={18}
                                            className="text-slate-400"
                                        />
                                    </div>
                                </div>
                                <h3 className="text-xl font-bold mb-2">
                                    {cls.title}
                                </h3>
                                <p className="text-slate-500 dark:text-slate-400 text-sm mb-6 flex-grow">
                                    Recorded on:{" "}
                                    {new Date(
                                        cls.scheduled_for,
                                    ).toLocaleString()}
                                </p>
                                <Button
                                    component={Link}
                                    href={`/recordings/${cls.id}`}
                                    fullWidth
                                    size="md"
                                    radius="md"
                                    variant="light"
                                    color="indigo"
                                    rightSection={<ExternalLink size={18} />}
                                >
                                    Watch Recording
                                </Button>
                            </div>
                        ))}

                {activeTab === "live" &&
                    classes.filter(
                        (c) =>
                            c.status === "ACTIVE" ||
                            c.status === "APPROVED" ||
                            c.status === "PENDING",
                    ).length === 0 && (
                        <div className="col-span-full py-20 text-center flex flex-col items-center">
                            <Clock
                                size={48}
                                className="text-slate-300 dark:text-slate-700 mb-4"
                            />
                            <h3 className="text-xl font-semibold mb-2">
                                No classes are live
                            </h3>
                            <p className="text-slate-500 max-w-md">
                                There are no live or upcoming classes scheduled
                                right now. Please check back later.
                            </p>
                        </div>
                    )}

                {activeTab === "recordings" &&
                    classes.filter(
                        (c) =>
                            c.recording_url ||
                            c.hasWhiteboardEvents ||
                            c.status === "COMPLETED" ||
                            c.status === "ENDED" ||
                            c.status === "ACTIVE",
                    ).length === 0 && (
                        <div className="col-span-full py-20 text-center flex flex-col items-center">
                            <Clock
                                size={48}
                                className="text-slate-300 dark:text-slate-700 mb-4"
                            />
                            <h3 className="text-xl font-semibold mb-2">
                                No recordings found
                            </h3>
                            <p className="text-slate-500 max-w-md">
                                No class recording videos are available at this
                                time.
                            </p>
                        </div>
                    )}
            </div>
        </main>
    );
}
