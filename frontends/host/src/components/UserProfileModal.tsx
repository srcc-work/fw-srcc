import React, { useState, useEffect } from "react";
import {
    Modal,
    Button,
    Avatar,
    Text,
    Group,
    Loader,
    Stack,
    Badge,
    Center,
    useMantineColorScheme,
} from "@mantine/core";
import { IconMessageCircle, IconMail } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { apiFetch, rewriteAssetUrl, supabase } from "@/lib/portal";
import { colors, radii } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";

interface UserProfileModalProps {
    userId: string;
    opened: boolean;
    onClose: () => void;
    userType?: "teacher" | "student" | "admin" | "parent";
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
    // parallel — this modal read it directly with no branch at all, so it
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

    // A parent's own account name (fetched below) isn't what the classroom needs
    // here — the relational "<child>'s parent" label (computed server-side at
    // token-mint time, passed in as initialName) is what identifies them in
    // context, so it takes priority over their real account name for this role.
    const displayName =
        userType === "parent"
            ? initialName || profile?.fullName || "Unknown User"
            : profile?.fullName || initialName || "Unknown User";
    const displayEmail = profile?.email || "";
    const initials = displayName.charAt(0).toUpperCase();

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={<Text fw={700} size="lg" style={{ color: c.textPrimary }}>User Profile</Text>}
            size="lg"
            radius={radii.xl}
            centered
            styles={{
                content: {
                    display: "flex",
                    flexDirection: "column",
                    maxHeight: "calc(100vh - 60px)",
                    backgroundColor: c.surfaceCard,
                    borderColor: c.border,
                    borderWidth: 1,
                    borderStyle: "solid",
                },
                header: { backgroundColor: c.surfaceCard, borderBottom: `1px solid ${c.border}` },
                body: { padding: 0, flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
            }}
        >
            <div style={{ flex: 1, overflowY: "auto" }}>
                {loading ? (
                    <Center py={80}>
                        <Loader color="ocean" />
                    </Center>
                ) : (
                    <Group align="center" gap="xl" style={{ padding: "40px 32px" }} wrap="nowrap">
                        <Avatar
                            src={profile?.avatarUrl ? rewriteAssetUrl(profile.avatarUrl) : null}
                            size={140}
                            radius={140}
                            color="ocean"
                        >
                            {initials}
                        </Avatar>

                        <Stack flex={1} gap="sm">
                            <div>
                                <Text fw={800} size="xl" style={{ fontSize: "2rem" }}>
                                    {displayName}
                                </Text>
                                <Group gap={8} mt={8}>
                                    {userType && (
                                        <Badge
                                            color="ocean"
                                            variant="light"
                                            size="lg"
                                            style={{ textTransform: "capitalize" }}
                                        >
                                            {userType}
                                        </Badge>
                                    )}
                                    <Badge variant="outline" color="gray" size="lg" style={{ fontFamily: "monospace" }}>
                                        ID {shortId(userId)}
                                    </Badge>
                                </Group>
                            </div>

                            {(profile?.email || displayEmail) && (
                                <Group gap="xs" mt="sm">
                                    <IconMail size={18} color={c.textMuted} />
                                    <Text size="md" c="dimmed">
                                        {profile?.email || displayEmail}
                                    </Text>
                                </Group>
                            )}

                            <Button
                                size="md"
                                color="ocean"
                                mt="lg"
                                leftSection={<IconMessageCircle size={18} />}
                                onClick={handleMessageClick}
                                style={{ maxWidth: 200 }}
                            >
                                Send Message
                            </Button>
                        </Stack>
                    </Group>
                )}
            </div>
        </Modal>
    );
}
