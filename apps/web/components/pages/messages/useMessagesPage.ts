"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SetStateAction,
} from "react";
import { api } from "@/lib/api/api-client";
import { isUuid } from "@/lib/api/pagination";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { parseKlipyMedia, withMediaPreview } from "@/lib/uploads/klipyMedia";
import { useMessageDrafts } from "@/providers/MessageDraftProvider";
import { useUser } from "@/providers/UserProvider";
import { useHeaderSearch } from "@/components/navigations/HeaderSearchProvider";
import { useConversationInbox } from "./useConversationInbox";
import { useMessageThread } from "./useMessageThread";

export type Conversation = {
  id: string;
  peer_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  banner_url: string | null;
  last_message: string | null;
  last_message_at: string;
  unread_count: number;
  request_state?: "sent" | "received" | null;
  member_count?: number;
  request_has_message?: boolean;
  can_message?: boolean;
  blocked_by_me?: boolean;
  can_block?: boolean;
};

export type Message = {
  id: string;
  sender_fursona_id: string;
  body: string;
  created_at: string;
  reply_to?: string | null;
  reply_sender_name?: string | null;
  edited_at?: string | null;
  pinned?: boolean;
  sender_name?: string;
  sender_avatar_url?: string | null;
};

function createMessageId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function useMessagesPage({
  conversationId,
  standalone,
}: {
  conversationId?: string;
  standalone: boolean;
}) {
  const { currentFursona, loading: userLoading } = useUser();
  const actor = currentFursona?.id;
  const router = useRouter();
  const params = useSearchParams();
  const { query, setQuery } = useHeaderSearch();
  const peer = params.get("peer");
  const selection = conversationId ?? params.get("conversation");
  const selectedId =
    selection && isUuid(selection.replace(/^g_/, "")) ? selection : null;
  const [pageVisible, setPageVisible] = useState(true);
  const [newMessageOpen, setNewMessageOpen] = useState(false);
  const [actionError, setActionError] = useState<{
    chatId: string | null;
    message: string;
  }>();
  const [openingPeer, setOpeningPeer] = useState(false);
  const { drafts, updateDraft, beginSend, finishSend } = useMessageDrafts();
  const [sending, setSending] = useState(false);
  const [replySelection, setReplySelection] = useState<{
    id: string;
    message: Message;
  } | null>(null);
  const replyTo =
    replySelection?.id === selectedId ? replySelection.message : null;
  const [editSelection, setEditSelection] = useState<{
    id: string;
    message: Message;
  } | null>(null);
  const [editText, setEditText] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const editMessage =
    editSelection?.id === selectedId ? editSelection.message : null;
  const setReplyTo = (message: Message | null) => {
    if (message?.sender_fursona_id === actor) return;
    setReplySelection(
      message && selectedId ? { id: selectedId, message } : null,
    );
    if (message) setEditSelection(null);
  };
  const startEdit = (message: Message) => {
    if (!selectedId || message.sender_fursona_id !== actor) return;
    setReplySelection(null);
    setEditSelection({ id: selectedId, message });
    setEditText(message.body);
  };
  const cancelEdit = () => setEditSelection(null);
  const [requestBusy, setRequestBusy] = useState(false);
  const sendingRef = useRef(false);
  const inbox = useConversationInbox({
    actor,
    query,
    enabled: !standalone,
    visible: pageVisible,
  });
  const thread = useMessageThread(actor ? selectedId : null, pageVisible);
  const { refresh } = thread;

  useEffect(() => {
    const update = () => setPageVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    const narrow = window.matchMedia("(max-width: 767px)");
    const syncRoute = () => {
      if (standalone && !narrow.matches)
        router.replace(`/messages?conversation=${selectedId}`, {
          scroll: false,
        });
      if (!standalone && narrow.matches)
        router.replace(`/messages/${selectedId}`, { scroll: false });
    };
    syncRoute();
    narrow.addEventListener("change", syncRoute);
    return () => narrow.removeEventListener("change", syncRoute);
  }, [router, selectedId, standalone]);

  const selectConversation = useCallback(
    (id: string, replace = false) => {
      const narrow = window.matchMedia("(max-width: 767px)").matches;
      const url = narrow ? `/messages/${id}` : `/messages?conversation=${id}`;
      if (replace) router.replace(url, { scroll: false });
      else router.push(url, { scroll: false });
    },
    [router],
  );

  useEffect(() => {
    if (!actor || standalone || !peer || !isUuid(peer)) return;
    let active = true;
    setOpeningPeer(true);
    void api
      .post<{ id: string }>("/api/social/messages", { peerId: peer })
      .then(({ id }) => {
        if (active) selectConversation(id, true);
      })
      .catch((cause) => {
        if (active) {
          setActionError({ chatId: null, message: getErrorMessage(cause) });
          router.replace("/messages");
        }
      })
      .finally(() => {
        if (active) setOpeningPeer(false);
      });
    return () => {
      active = false;
    };
  }, [actor, peer, router, selectConversation, standalone]);

  const loadConversation = async (reconcile = false) => {
    await refresh(true, reconcile);
    if (!standalone) await inbox.loadConversations();
  };

  const closeConversation = () =>
    router.replace("/messages", { scroll: false });
  const openPeer = async (id: string) => {
    const result = await api.post<{ id: string }>("/api/social/messages", {
      peerId: id,
    });
    if (actor !== api.getActingFursona()) return;
    selectConversation(result.id);
    void inbox.loadConversations();
  };

  const draftScope = actor && selectedId ? `${actor}:${selectedId}` : null;
  const draft = draftScope ? (drafts[draftScope] ?? "") : "";
  const setDraft = (value: SetStateAction<string>) => {
    if (draftScope) updateDraft(draftScope, value);
  };

  const send = async (body: string, fromDraft: boolean) => {
    if (
      !selectedId ||
      !draftScope ||
      !body ||
      body.length > 4000 ||
      sendingRef.current ||
      thread.clearing
    )
      return;
    const pendingKey = `${draftScope}:${fromDraft ? "text" : "media"}`;
    const replyTarget = fromDraft ? replyTo?.id : undefined;
    const clientId = beginSend(
      pendingKey,
      JSON.stringify([body, replyTarget]),
      createMessageId,
    );
    sendingRef.current = true;
    setSending(true);
    setActionError(undefined);
    try {
      await api.post(`/api/social/messages/${selectedId}`, {
        body,
        clientId,
        replyTo: replyTarget,
      });
      finishSend(pendingKey, clientId);
      if (fromDraft) setReplyTo(null);
      if (fromDraft) setDraft((current) => (current === draft ? "" : current));
      await loadConversation();
    } catch (cause) {
      setActionError({ chatId: selectedId, message: getErrorMessage(cause) });
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const respondToRequest = async (accept: boolean) => {
    if (!selectedId || requestBusy) return;
    setRequestBusy(true);
    setActionError(undefined);
    try {
      await api.post(`/api/social/messages/${selectedId}/request`, { accept });
      if (!accept) closeConversation();
      if (accept) await loadConversation();
      else if (!standalone) await inbox.loadConversations();
    } catch (cause) {
      setActionError({ chatId: selectedId, message: getErrorMessage(cause) });
    } finally {
      setRequestBusy(false);
    }
  };

  const clearChat = async () => {
    if (sendingRef.current)
      throw new Error("Wait for the message to finish sending.");
    await thread.clearChat();
    if (!standalone) await inbox.loadConversations();
  };

  const messageAction = async (
    messageId: string,
    action: "edit" | "delete" | "pin" | "unpin",
    body?: string,
  ) => {
    if (!selectedId) return;
    await api.post(`/api/social/messages/${selectedId}/actions`, {
      messageId,
      action,
      body,
    });
    thread.updateMessage(messageId, (message) => {
      if (action === "delete") return null;
      if (action === "edit" && body !== undefined)
        return { ...message, body, edited_at: new Date().toISOString() };
      return { ...message, pinned: action === "pin" };
    });
    await loadConversation(true);
  };

  const saveEdit = async () => {
    if (!editMessage || editBusy || !editText.trim()) return;
    setEditBusy(true);
    try {
      await messageAction(editMessage.id, "edit", editText.trim());
      setEditSelection(null);
    } finally {
      setEditBusy(false);
    }
  };

  const forwardMessage = async (destination: string, message: Message) => {
    if (!isUuid(destination.replace(/^g_/, "")))
      throw new Error("Choose a conversation.");
    const actingFursona = api.getActingFursona();
    if (!actor || (actingFursona && actingFursona !== actor))
      throw new Error("Your active fursona changed.");
    const key = `${actor}:forward:${destination}:${message.id}`;
    const clientId = beginSend(key, message.body, createMessageId);
    await api.post(`/api/social/messages/${destination}`, {
      body: message.body,
      clientId,
    });
    finishSend(key, clientId);
  };

  const chatError =
    thread.error ||
    (actionError?.chatId === selectedId ? actionError.message : "");

  return {
    actor,
    chatError,
    currentFursona,
    userLoading,
    inbox,
    query,
    setQuery,
    thread,
    selectedId,
    selectionPending:
      Boolean(selection && userLoading) ||
      Boolean(peer && openingPeer) ||
      thread.loading,
    closeConversation,
    loadConversation,
    selectConversation,
    openPeer,
    clearChat,
    respondToRequest,
    requestBusy,
    newMessageOpen,
    setNewMessageOpen,
    draft,
    setDraft,
    replyTo,
    setReplyTo,
    editMessage,
    editText,
    setEditText,
    editBusy,
    startEdit,
    cancelEdit,
    saveEdit,
    messageAction,
    forwardMessage,
    sending: sending || thread.clearing,
    sendMessage: () => send(draft.trim(), true),
    sendMedia: async (url: string) => {
      const media = parseKlipyMedia(url);
      if (media)
        await send(withMediaPreview(media.url, media.previewUrl), false);
    },
  };
}
