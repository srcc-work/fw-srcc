"use client";
import { useState } from "react";
import { ArrowRight, Play } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { useMedia } from "@/hooks/useSiteContent";
import type { VideoRow } from "@/lib/siteContent";
import { videoEmbed } from "@/lib/video";

const external = (url: string) => (url.startsWith("/") ? {} : { target: "_blank", rel: "noopener noreferrer" });

// Loads the player only on click, so visitors who never press play are not tracked and the page stays fast.
function VideoCard({ video }: { video: VideoRow }) {
    const [playing, setPlaying] = useState(false);
    const v = videoEmbed(video.videoUrl);
    if (!v) return null;
    return (
        <article>
            <div className="relative aspect-video overflow-hidden rounded-lg bg-[#11224E]">
                {playing ? <iframe src={v.embed} title={video.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen className="h-full w-full" /> : (
                    <button type="button" onClick={() => setPlaying(true)} aria-label={`Play ${video.title}`} className="group h-full w-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {v.thumb && <img src={v.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />}
                        <span className="absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F87B1B] text-white transition-transform group-hover:scale-105"><Play className="h-6 w-6" /></span>
                    </button>
                )}
            </div>
            <h3 className="mt-3 font-bold text-[#11224E]">{video.title}</h3>
            <p className="mt-1 text-sm text-slate-600">{[video.category, video.description].filter(Boolean).join(". ")}</p>
        </article>
    );
}

export function VideosSection() {
    const { videos } = useMedia();
    if (videos.length === 0) return null;
    return (
        <SectionFrame id="videos" label="Watch" title="Videos and podcasts" layout="stacked">
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">{videos.map((v) => <VideoCard key={v.id} video={v} />)}</div>
        </SectionFrame>
    );
}

export function AdsSection() {
    const { ads } = useMedia();
    if (ads.length === 0) return null;
    return (
        <section aria-label="Announcements" className="border-t border-slate-200 bg-[#F4F6FB] py-12">
            <div className="mx-auto grid max-w-7xl gap-5 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
                {ads.map((a) => (
                    <article key={a.id} className={`overflow-hidden rounded-lg border border-slate-200 bg-white ${ads.length === 1 ? "md:col-span-2 md:grid md:grid-cols-2" : ""}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {a.imageUrl && <img src={a.imageUrl} alt="" loading="lazy" className="aspect-[16/7] w-full object-cover" />}
                        <div className="p-6">
                            <h2 className="text-xl font-extrabold text-[#11224E]">{a.title}</h2>
                            {a.description && <p className="mt-2 text-slate-600">{a.description}</p>}
                            {a.linkUrl && <a href={a.linkUrl} {...external(a.linkUrl)} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#11224E] px-4 py-2.5 text-sm font-semibold text-white">{a.linkLabel || "Know more"}<ArrowRight className="h-4 w-4" /></a>}
                        </div>
                    </article>
                ))}
            </div>
        </section>
    );
}

export function LinksSection() {
    const { links } = useMedia();
    if (links.length === 0) return null;
    return (
        <SectionFrame id="links" label="Resources" title="Useful links">
            <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {links.map((l) => <li key={l.id}><a href={l.url} {...external(l.url)} className="flex items-center justify-between gap-4 py-4 text-[#11224E] hover:underline"><span><span className="font-bold">{l.label}</span>{l.description && <span className="block text-sm text-slate-600">{l.description}</span>}</span><ArrowRight className="h-4 w-4 shrink-0" /></a></li>)}
            </ul>
        </SectionFrame>
    );
}
