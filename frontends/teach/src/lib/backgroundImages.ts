// Static virtual-background images for track-processors' `mode:
// 'virtual-background'` (see TeacherClassroom.tsx's applyBackgroundProcessor/
// setBackgroundImage and @livekit/track-processors' BackgroundProcessor).
// Self-hosted under public/backgrounds/ rather than hotlinked - the
// processor loads them via `new Image()` with `crossOrigin` set, which
// throws unless the host sends CORS headers; self-hosting sidesteps that
// entirely and avoids depending on a third-party site's uptime during a
// live class. All 5 are CC0 (public domain, no attribution required) photos
// sourced via Openverse.
export interface VirtualBackgroundOption {
  id: string;
  label: string;
  path: string;
  thumbPath: string;
}

export const VIRTUAL_BACKGROUND_OPTIONS: VirtualBackgroundOption[] = [
  { id: "bg1", label: "Library", path: "/backgrounds/bg1.jpg", thumbPath: "/backgrounds/thumbs/bg1-thumb.jpg" },
  { id: "bg2", label: "Home Office", path: "/backgrounds/bg2.jpg", thumbPath: "/backgrounds/thumbs/bg2-thumb.jpg" },
  { id: "bg3", label: "Conference Room", path: "/backgrounds/bg3.jpg", thumbPath: "/backgrounds/thumbs/bg3-thumb.jpg" },
  { id: "bg4", label: "Office Lounge", path: "/backgrounds/bg4.jpg", thumbPath: "/backgrounds/thumbs/bg4-thumb.jpg" },
  { id: "bg5", label: "Meeting Room", path: "/backgrounds/bg5.jpg", thumbPath: "/backgrounds/thumbs/bg5-thumb.jpg" },
];
