"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, BulbTubeSpark, Comment1, CreditCard, Envelope1, Globe2, UserCircle1, Video } from "@tailgrids/icons";
import { Mascot } from "@/components/mascot/Mascot";
import { Chip } from "@/components/ui/Chip";
import { DashboardSkeleton } from "@/components/ui/Panel";
import { Page } from "@/components/workspace/Page";
import { usePortalData } from "@/hooks/usePortalApi";
import { fmtDateTime } from "@/lib/format";

interface Integration { key: string; connected: boolean; partial?: boolean; testMode?: boolean; count?: number; lastUsedAt?: string | null }
interface About { name: string; icon: ReactNode; does: string; steps: string[]; settings: string[]; href?: string; linkLabel?: string; counted?: (n: number) => string }

const ABOUT: Record<string, About> = {
    WHATSAPP: {
        name: "WhatsApp", icon: <Comment1 />, does: "Sends class, fee, test and notice updates to people who allowed it, and takes doubts by reply.", href: "/whatsapp", linkLabel: "Permissions and message log",
        counted: (n) => `${n} ${n === 1 ? "person has" : "people have"} allowed messages`,
        steps: ["Create a Meta business account and add a phone number to WhatsApp there.", "Make one approved message template with a title and a text.", "Give your developer the access token, phone number ID, app secret and a verify word of your choice."],
        settings: ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_TEMPLATE_NAME"],
    },
    OPENAI: {
        name: "AI helper (OpenAI)", icon: <BulbTubeSpark />, does: "Turns PDFs into tests, sorts questions by difficulty, and answers teachers in the portal and the browser plugin.",
        steps: ["Create an account at platform.openai.com and add a small prepaid amount.", "Create an API key and set a monthly spending limit.", "Give the key to your developer."], settings: ["OPENAI_API_KEY", "OPENAI_MODEL"],
    },
    RAZORPAY: {
        name: "Razorpay", icon: <CreditCard />, does: "Takes registration fees and installments online. Receipts are made by themselves.", href: "/payments", linkLabel: "Fee ledger",
        steps: ["Open a Razorpay account for the institute and finish its verification.", "Create live API keys under Account and Settings.", "Give both keys to your developer."], settings: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"],
    },
    LIVEKIT: {
        name: "Live classes (LiveKit)", icon: <Video />, does: "Carries video, voice and the whiteboard in online classes, and records them.", href: "/recordings", linkLabel: "Recordings",
        steps: ["Create a project at cloud.livekit.io.", "Copy its address, API key and API secret.", "Give all three to your developer."], settings: ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"],
    },
    EMAIL: {
        name: "Email (Gmail)", icon: <Envelope1 />, does: "Sends invitations, password links, fee reminders and receipts.", href: "/email-settings", linkLabel: "Templates and delivery log",
        steps: ["Choose the Gmail or Workspace address messages should come from.", "Your developer allows this app to send from it once, in the Google console."], settings: ["GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN"],
    },
    FACE: {
        name: "Face attendance", icon: <UserCircle1 />, does: "Fills in the roll-call from the camera, for students whose guardian agreed. No photos are kept.", href: "/face-attendance", linkLabel: "Consent and set-up",
        counted: (n) => `${n} ${n === 1 ? "student is" : "students are"} set up`,
        steps: ["Your developer creates one secret key that locks the face data.", "Record a guardian's consent for each student, then scan once."], settings: ["FACE_DATA_KEY"],
    },
};
const TEACHER_PORTAL = process.env.NEXT_PUBLIC_TEACHER_URL;

export default function AppsPage() {
    const { data } = usePortalData<{ integrations: Integration[] }>("/admin/integrations");
    const on = data?.integrations.filter((i) => i.connected).length ?? 0;
    return (
        <Page>
            <section className="raise flex items-center gap-5 rounded-3xl bg-[#11224E] p-5 text-white dark:bg-[#152a5e] sm:p-7">
                <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold sm:text-2xl">{data ? `${on} of ${data.integrations.length} services connected` : "Connected services"}</h2>
                    <p className="mt-1 max-w-xl text-sm text-white/80">Everything outside this portal that it works with, whether it is switched on, and how to connect it.</p>
                </div>
                <Mascot pose="point" size={104} onNavy className="hidden sm:block" />
            </section>
            {!data ? <DashboardSkeleton /> : (
                <ul className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                    {data.integrations.map((i) => {
                        const a = ABOUT[i.key];
                        return (
                            <li key={i.key} className="raise rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-start gap-4">
                                    <span className="depth-tile flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#11224E] text-white dark:bg-[#F87B1B] [&>svg]:size-5">{a.icon}</span>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-[#11224E] dark:text-white">{a.name}</h3><Chip tone={!i.connected ? "neutral" : i.partial || i.testMode ? "warning" : "success"}>{!i.connected ? "Not connected" : i.testMode ? "Test mode" : i.partial ? "Partly set up" : "Connected"}</Chip></div>
                                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{a.does}</p>
                                        {i.partial && <p className="mt-1 text-sm font-medium">Messages can be sent, but replies and delivery ticks need the app secret and verify word.</p>}
                                        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{[a.counted?.(i.count ?? 0), i.lastUsedAt && `last used ${fmtDateTime(i.lastUsedAt)}`].filter(Boolean).join(", ")}</p>
                                        <div className="mt-3 flex flex-wrap items-start gap-x-5 gap-y-2">
                                            {a.href && <Link href={a.href} className="inline-flex items-center gap-1 text-sm font-semibold text-[#11224E] underline-offset-4 hover:underline dark:text-white">{a.linkLabel} <ArrowRight size={14} /></Link>}
                                            <details className="w-full" open={!i.connected}>
                                                <summary className="cursor-pointer text-sm font-semibold text-slate-600 dark:text-slate-300">How to connect it</summary>
                                                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-200">{a.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                                                <p className="mt-2 break-words text-xs text-slate-500 dark:text-slate-400">For your developer, on the server: {a.settings.join(", ")}. Never send keys by chat or email.</p>
                                            </details>
                                        </div>
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                    <li className="raise rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-start gap-4">
                            <span className="depth-tile flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#11224E] text-white dark:bg-[#F87B1B] [&>svg]:size-5"><Globe2 /></span>
                            <div className="min-w-0">
                                <h3 className="font-bold text-[#11224E] dark:text-white">Browser plugin for teachers</h3>
                                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Classes, attendance, doubts, Ask AI and the Almira in a side panel of Chrome or Edge. It hides itself while a live class is open. Teachers download it from their own portal, under Workspace, Apps and Plugins.</p>
                                {TEACHER_PORTAL && <a href={`${TEACHER_PORTAL}/apps`} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#11224E] underline-offset-4 hover:underline dark:text-white">Open in the teacher portal <ArrowRight size={14} /></a>}
                            </div>
                        </div>
                    </li>
                </ul>
            )}
        </Page>
    );
}
