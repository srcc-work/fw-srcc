"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Message2Reversed as IconMessageCircle } from "@tailgrids/icons";
import { useChat } from "@/hooks/useChat";
import { ConversationList } from "@/components/chat/ConversationList";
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
                    onSelect={setActiveConversationId}
                    onNew={() => setNewModalOpen(true)}
                />
            </div>

            {activeConv && (
                <div className="fixed inset-0 z-50 flex justify-end bg-[#11224E]/60" onClick={() => setActiveConversationId(null)}>
                    <aside
                        role="dialog"
                        aria-modal="true"
                        aria-label={`Conversation with ${activeConv.title}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex h-full w-[720px] max-w-full min-h-0 border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A]"
                    >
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
                            onBack={() => setActiveConversationId(null)}
                        />
                    </aside>
                </div>
            )}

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
