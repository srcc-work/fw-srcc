"use client";

import { useScreen } from "@/hooks/useScreen";
import React, { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Message2Reversed as IconMessageCircle } from "@tailgrids/icons";
import { useChat } from "@/hooks/useChat";
import { ConversationList } from "@/components/chat/ConversationList";
import { Modal } from "@/components/ui/Modal";
import { MessageThread } from "@/components/chat/MessageThread";
import { NewConversationModal } from "@/components/chat/NewConversationModal";

import { PageShell } from "@/components/PageShell";
import { SubNavbar } from "@/components/SubNavbar";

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

    // The address says which conversation is open; the chat store follows it.
    const [openId, setOpenId] = useScreen<string | null>("chat", null, (id) => id);
    useEffect(() => { setActiveConversationId(openId); }, [openId, setActiveConversationId]);
    useEffect(() => () => setActiveConversationId(null), [setActiveConversationId]);

    const [newModalOpen, setNewModalOpen] = useScreen("new-message", false);
    const searchParams = useSearchParams();
    const router = useRouter();
    const newId = searchParams.get("newId");
    const convId = searchParams.get("convId");

    useEffect(() => {
        if (newId && !loading) {
            startDirectMessage(newId).then((cId) => {
                if (cId) {
                    router.replace(`/chat?screen=chat.${cId}`);
                }
            });
        } else if (convId && !loading) {
            if (!conversations.some((c) => c.id === convId)) {
                // Conversation not loaded yet, fetch it
                fetchConversations();
            }
            router.replace(`/chat?screen=chat.${convId}`);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [newId, convId, loading, router]);

    const activeConv =
        conversations.find((c) => c.id === openId) || null;

    return (
        <PageShell>
            <SubNavbar
                actions={
                    <button
                        onClick={() => setNewModalOpen(true)}
                        className="flex items-center gap-2 px-4 py-2 bg-[#F87B1B] hover:opacity-90 text-white text-xs font-bold rounded-lg transition-all active:scale-95"
                    >
                        <IconMessageCircle size={16} />
                        <span>New Chat</span>
                    </button>
                }
            />
            <div className="flex-1 min-h-0 overflow-y-auto">
                <ConversationList
                    conversations={conversations}
                    activeId={activeConversationId}
                    onSelect={setOpenId}
                    onNew={() => setNewModalOpen(true)}
                />
            </div>

            {activeConv && (
                <Modal opened onClose={() => setOpenId(null)} title={activeConv.title} description={activeConv.type === "COURSE_GROUP" ? "Group conversation" : "Direct conversation"} size="lg" noPadding>
                    <div className="flex h-[calc(100dvh-20rem)] min-h-[22rem] overflow-hidden rounded-2xl">
                        <MessageThread
                            conversation={activeConv}
                            messages={messages}
                            onSendMessage={async (text, attachment) => {
                                if (activeConversationId) {
                                    await sendMessage(activeConversationId, text, attachment);
                                }
                            }}
                            onLoadMore={async () => {
                                if (activeConversationId && messages.length > 0) {
                                    return await loadMessages(activeConversationId, messages.length, 50);
                                }
                                return 0;
                            }}
                        />
                    </div>
                </Modal>
            )}

            <NewConversationModal
                opened={newModalOpen}
                onClose={() => setNewModalOpen(false)}
                onSearch={searchUsers}
                onStartConversation={async (userId) => {
                    const id = await startDirectMessage(userId);
                    if (id) setOpenId(id);
                }}
            />
        </PageShell>
    );
}
