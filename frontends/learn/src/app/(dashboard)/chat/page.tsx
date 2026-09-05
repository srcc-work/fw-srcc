"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
    IconMessages,
    IconMessageCircle,
    IconSearch,
} from "@tabler/icons-react";
import { useChat } from "@/hooks/useChat";
import { ConversationList } from "@/components/chat/ConversationList";
import { MessageThread } from "@/components/chat/MessageThread";
import { NewConversationModal } from "@/components/chat/NewConversationModal";
import { Affix, ActionIcon } from "@mantine/core";

import { PageShell } from "@/components/PageShell";

export default function ChatPage() {
    const {
        conversations,
        activeConversationId,
        setActiveConversationId,
        messages,
        sendMessage,
        searchUsers,
        startDirectMessage,
        loadMessages,
        loading,
        fetchConversations,
    } = useChat();

    const [newModalOpen, setNewModalOpen] = useState(false);
    const searchParams = useSearchParams();
    const router = useRouter();
    const newId = searchParams.get("newId");
    const convId = searchParams.get("convId");

    useEffect(() => {
        if (newId && !loading) {
            startDirectMessage(newId).then((cId) => {
                if (cId) {
                    router.replace("/chat");
                }
            });
        } else if (convId && !loading) {
            if (!conversations.some((c) => c.id === convId)) {
                // Conversation not loaded yet, fetch it
                fetchConversations();
            }
            setActiveConversationId(convId);
            router.replace("/chat");
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [newId, convId, loading, router]);

    const activeConv =
        conversations.find((c) => c.id === activeConversationId) || null;

    return (
        <PageShell
            title="Messages"
            icon={<IconMessages size={20} />}
            actions={
                <button
                    onClick={() => setNewModalOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg shadow-md transition-all active:scale-95"
                >
                    <IconMessageCircle size={16} />
                    <span>New Chat</span>
                </button>
            }
        >
            <div className="flex-1 h-full flex min-h-0 w-full bg-white dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800">
                <ConversationList
                    conversations={conversations}
                    activeId={activeConversationId}
                    onSelect={setActiveConversationId}
                    onNew={() => setNewModalOpen(true)}
                />

                <MessageThread
                    conversation={activeConv}
                    messages={messages}
                    onSendMessage={async (text, attachment) => {
                        if (activeConversationId) {
                            await sendMessage(activeConversationId, text, attachment);
                        }
                    }}
                    onLoadMore={async () => {
                        if (activeConversationId) {
                            if (messages.length > 0) {
                                return await loadMessages(
                                    activeConversationId,
                                    messages.length,
                                    50,
                                );
                            }
                        }
                        return 0;
                    }}
                    onBack={() => setActiveConversationId(null)}
                />
            </div>


            <NewConversationModal
                opened={newModalOpen}
                onClose={() => setNewModalOpen(false)}
                onSearch={searchUsers}
                onStartConversation={async (userId) => {
                    await startDirectMessage(userId);
                }}
            />
        </PageShell>
    );
}
