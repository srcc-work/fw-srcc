import React, { useState, useEffect } from "react";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Comment1 } from "@tailgrids/icons";
import { Envelope1 } from "@tailgrids/icons";
import { useRouter } from "next/navigation";
import { apiFetch, rewriteAssetUrl, supabase } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";

interface UserProfileModalProps {
    userId: string;
    opened: boolean;
    onClose: () => void;
    userType?: "teacher" | "student" | "admin";
    initialName?: string;
}

export function UserProfileModal({
    userId,
    opened,
    onClose,
    userType,
    initialName,
}: UserProfileModalProps) {
    const router = useRouter();
    const [profile, setProfile] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    // `colors.*` is a static light-mode palette with a `colors.dark`
    // parallel - this modal read it directly with no branch at all, so it
    // rendered a light-mode header/border/text color regardless of theme.
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    useEffect(() => {
        if (opened && userId) {
            setLoading(true);
            // Fetch user profile from auth service using the search/user endpoint
            supabase.getSession().then(({ data }) => {
                const token = data.session?.access_token || "";
                apiFetch(`/auth/users/${userId}`, token)
                    .then((res) => {
                        if (res.success && res.user) {
                            setProfile(res.user);
                        }
                    })
                    .catch((err) => {
                        console.error("Failed to load user profile", err);
                    })
                    .finally(() => {
                        setLoading(false);
                    });
            });
        } else {
            setProfile(null);
        }
    }, [opened, userId]);

    const handleMessageClick = () => {
        onClose();
        // Redirect to chat and pass the newId to start a direct message
        router.push(`/chat?newId=${userId}`);
    };

    const displayName = profile?.fullName || initialName || "Unknown User";
    const displayEmail = profile?.email || "";
    const initials = displayName.charAt(0).toUpperCase();
    const avatarSrc = profile?.avatarUrl ? rewriteAssetUrl(profile.avatarUrl) : null;

    return (
        <Modal opened={opened} onClose={onClose} title="Profile" size="600px" noPadding>
            <div style={{ maxHeight: "calc(100vh - 60px)", overflowY: "auto" }}>
                {loading ? (
                    <div className="flex justify-center py-20">
                        <div className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                    </div>
                ) : (
                    <div className="flex items-center gap-8 flex-nowrap" style={{ padding: "40px 32px" }}>
                        {avatarSrc ? (
                            <img
                                src={avatarSrc}
                                alt={displayName}
                                className="w-[140px] h-[140px] rounded-full object-cover shrink-0"
                            />
                        ) : (
                            <span
                                className="flex items-center justify-center w-[140px] h-[140px] rounded-full text-white text-4xl font-semibold shrink-0"
                                style={{ backgroundColor: colors.primary }}
                            >
                                {initials}
                            </span>
                        )}

                        <div className="flex-1 flex flex-col gap-3">
                            <div>
                                <p className="font-extrabold" style={{ fontSize: "2rem" }}>
                                    {displayName}
                                </p>
                                <div className="flex items-center gap-2 mt-2">
                                    {userType && (
                                        <span
                                            className="inline-flex items-center text-sm font-medium rounded-full px-2.5 py-1 capitalize"
                                            style={{ backgroundColor: colors.primary, color: "#FFFFFF" }}
                                        >
                                            {userType}
                                        </span>
                                    )}
                                    <span
                                        className="inline-flex items-center text-sm font-medium rounded-full px-2.5 py-1 font-mono"
                                        style={{ border: "1px solid #CBD5E1", color: "#64748B" }}
                                    >
                                        ID {shortId(userId)}
                                    </span>
                                </div>
                            </div>

                            {(profile?.email || displayEmail) && (
                                <div className="flex items-center gap-2 mt-2">
                                    <Envelope1 size={18} color={c.textMuted} />
                                    <span className="text-base text-slate-500">
                                        {profile?.email || displayEmail}
                                    </span>
                                </div>
                            )}

                            <Button
                                size="md"
                                className="mt-3"
                                style={{ maxWidth: 200 }}
                                leftSection={<Comment1 size={18} />}
                                onClick={handleMessageClick}
                            >
                                Send Message
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
}
