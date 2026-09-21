"use client";

import { OpenBook } from "@tailgrids/icons";

interface Episode {
    id: string;
    title: string;
    description: string | null;
    videoUrl: string | null;
    durationSeconds: number | null;
}

export function EpisodePlayer({ episode }: { episode: Episode | null }) {
    if (!episode) {
        return (
            <div className="aspect-video rounded-2xl bg-[#11224E] flex flex-col items-center justify-center gap-2 text-white/60">
                <OpenBook size={32} />
                <p className="text-sm font-medium">Select an episode to start watching</p>
            </div>
        );
    }
    return (
        <div className="flex flex-col gap-3">
            <div className="aspect-video rounded-2xl overflow-hidden bg-black">
                {episode.videoUrl ? (
                    <video key={episode.id} src={episode.videoUrl} controls className="w-full h-full" />
                ) : (
                    <div className="w-full h-full flex items-center justify-center text-white/60 text-sm">Video unavailable</div>
                )}
            </div>
            <div>
                <p className="font-bold text-base text-slate-900 dark:text-white">{episode.title}</p>
                {episode.description && <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{episode.description}</p>}
            </div>
        </div>
    );
}
