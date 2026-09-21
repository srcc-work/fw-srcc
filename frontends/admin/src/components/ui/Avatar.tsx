"use client";

// Solid navy + white initial, never a tint+matching-text circle (locked
// "no duotone" rule) - canonical avatar-initials treatment for every
// user-identity circle in this app (directory tables, chat, detail modals).
export function Avatar({
    name,
    avatarUrl,
    size = 36,
    className = "",
}: {
    name: string;
    avatarUrl?: string | null;
    size?: number;
    className?: string;
}) {
    return (
        <div
            className={`rounded-full flex items-center justify-center font-semibold shrink-0 overflow-hidden bg-[#11224E] text-white ${className}`}
            style={{ width: size, height: size, fontSize: size * 0.4 }}
        >
            {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt={name} className="w-full h-full object-cover" />
            ) : (
                (name || "?").charAt(0).toUpperCase()
            )}
        </div>
    );
}
