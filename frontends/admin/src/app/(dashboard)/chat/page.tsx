"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Comment1Dots } from "@tailgrids/icons";
import { useChat } from "@/hooks/useChat";
import { ConversationList } from "@/components/chat/ConversationList";
import { MessageThread } from "@/components/chat/MessageThread";
import { NewConversationModal } from "@/components/chat/NewConversationModal";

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
        <div className="flex flex-col h-full w-full">
            <div className="flex-1 h-full flex min-h-0 w-full bg-[var(--surface-card)] border-t border-[var(--border)]">
                <ConversationList
                    conversations={conversations}
                    activeId={activeConversationId}
                    onSelect={setActiveConversationId}
                    onNew={() => setNewModalOpen(true)}
                />

                <MessageThread
                    conversation={activeConv}
                    messages={messages}
                    onSendMessage={async (text) => {
                        if (activeConversationId) {
                            await sendMessage(activeConversationId, text);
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
                />
            </div>

            <NewConversationModal
                opened={newModalOpen}
                onClose={() => setNewModalOpen(false)}
                onSearch={searchUsers}
                onStartConversation={startDirectMessage}
            />
        </div>
    );
}
