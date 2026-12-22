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
import { useConversationInbox, type InboxView } from "./useConversationInbox";
import { useMessagePreferences } from "@/hooks/social/messages/useMessagePreferences";
import { useQueryClient } from "@tanstack/react-query";
import { useMessageThread } from "./useMessageThread";
import { type MessageAttachmentKind } from "@/lib/uploads/messageAttachments";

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
  pinned_chat?: boolean;
  muted?: boolean;
  marked_unread?: boolean;
  last_read_at?: string | null;
  last_read_id?: string | null;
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
  attachment_kind?: MessageAttachmentKind | null;
  reactions?: { emoji: string; count: number; mine: boolean }[];
};

export type AttachmentDraft = {
  file: File;
  kind: MessageAttachmentKind;
  token: string;
};
type SendAttempt = {
  chatId: string;
  clientId: string;
  body: string;
  replyTarget?: string;
  attachment?: AttachmentDraft;
  fromDraft: boolean;
  draft: string;
  key: string;
};
type SendStatus = {
  attempt: SendAttempt;
  state: "sending" | "sent" | "failed";
  error?: string;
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
  const {
    currentFursona,
    loading: userLoading,
    switchCurrentFursona,
  } = useUser();
  const queryClient = useQueryClient();
  const actor = currentFursona?.id;
  const router = useRouter();
  const params = useSearchParams();
  const { query, setQuery } = useHeaderSearch();
  const preference = useMessagePreferences(actor);
  const requestedActor = params.get("as");
  const needsPersonaSwitch = isUuid(requestedActor) && requestedActor !== actor;
  const rawView = params.get("view");
  const view: InboxView =
    rawView === "unread" || rawView === "requests" ? rawView : "all";
  const returnQuery = view === "all" ? "" : `?view=${view}`;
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
  const [sendStatus, setSendStatus] = useState<SendStatus>();
  const [attachmentSelection, setAttachmentSelection] = useState<{
    chatId: string;
    value: AttachmentDraft;
  }>();
  const attachment =
    attachmentSelection?.chatId === selectedId
      ? attachmentSelection.value
      : undefined;
  const selectAttachment = (file: File, kind: AttachmentDraft["kind"]) => {
    if (selectedId)
      setAttachmentSelection({
        chatId: selectedId,
        value: { file, kind, token: createMessageId() },
      });
  };
  const clearAttachment = () => setAttachmentSelection(undefined);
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
    enabled: !standalone && !needsPersonaSwitch,
    view,
    visible: pageVisible,
  });
  const thread = useMessageThread(
    actor && !needsPersonaSwitch ? selectedId : null,
    pageVisible,
    actor,
  );
  const { refresh } = thread;

  useEffect(() => {
    if (!needsPersonaSwitch || !actor || userLoading || !requestedActor) return;
    void switchCurrentFursona(requestedActor).catch((cause) => {
      setActionError({ chatId: null, message: getErrorMessage(cause) });
      router.replace(`/messages${returnQuery}`);
    });
  }, [
    actor,
    needsPersonaSwitch,
    requestedActor,
    returnQuery,
    router,
    switchCurrentFursona,
    userLoading,
  ]);

  useEffect(() => {
    const update = () => setPageVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (!selectedId || needsPersonaSwitch) return;
    const narrow = window.matchMedia("(max-width: 767px)");
    const syncRoute = () => {
      if (standalone && !narrow.matches)
        router.replace(`/messages?conversation=${selectedId}&view=${view}`, {
          scroll: false,
        });
      if (!standalone && narrow.matches)
        router.replace(`/messages/${selectedId}${returnQuery}`, {
          scroll: false,
        });
    };
    syncRoute();
    narrow.addEventListener("change", syncRoute);
    return () => narrow.removeEventListener("change", syncRoute);
  }, [needsPersonaSwitch, returnQuery, router, selectedId, standalone, view]);

  const selectConversation = useCallback(
    (id: string, replace = false) => {
      const narrow = window.matchMedia("(max-width: 767px)").matches;
      const url = narrow
        ? `/messages/${id}${returnQuery}`
        : `/messages?conversation=${id}&view=${view}`;
      if (replace) router.replace(url, { scroll: false });
      else router.push(url, { scroll: false });
    },
    [returnQuery, router, view],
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
    router.replace(`/messages${returnQuery}`, { scroll: false });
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

  const deliver = async (attempt: SendAttempt) => {
    if (sendingRef.current || thread.clearing || attempt.chatId !== selectedId)
      return;
    sendingRef.current = true;
    setSending(true);
    setSendStatus({ attempt, state: "sending" });
    setActionError(undefined);
    try {
      if (attempt.attachment) {
        const form = new FormData();
        form.set("file", attempt.attachment.file);
        form.set("kind", attempt.attachment.kind);
        form.set("body", attempt.body);
        if (attempt.replyTarget) form.set("replyTo", attempt.replyTarget);
        await api.post(
          `/api/social/messages/${attempt.chatId}/attachment/${attempt.clientId}`,
          form,
        );
      } else {
        await api.post(`/api/social/messages/${attempt.chatId}`, {
          body: attempt.body,
          clientId: attempt.clientId,
          replyTo: attempt.replyTarget,
        });
      }
      finishSend(attempt.key, attempt.clientId);
      setSendStatus({ attempt, state: "sent" });
      if (attempt.fromDraft) {
        setReplySelection((current) =>
          current?.message.id === attempt.replyTarget ? null : current,
        );
        setDraft((current) => (current === attempt.draft ? "" : current));
        if (attempt.attachment)
          setAttachmentSelection((current) =>
            current?.value.token === attempt.attachment?.token
              ? undefined
              : current,
          );
      }
      await loadConversation();
    } catch (cause) {
      setSendStatus({
        attempt,
        state: "failed",
        error: getErrorMessage(cause),
      });
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const send = async (body: string, fromDraft: boolean) => {
    const media = fromDraft ? attachment : undefined;
    if (
      !selectedId ||
      !draftScope ||
      (!body && !media) ||
      body.length > 4000 ||
      sendingRef.current ||
      thread.clearing
    )
      return;
    const key = `${draftScope}:${fromDraft ? "text" : "sticker"}`;
    const replyTarget = fromDraft ? replyTo?.id : undefined;
    const clientId = beginSend(
      key,
      JSON.stringify([body, replyTarget, media?.token]),
      createMessageId,
    );
    await deliver({
      body,
      clientId,
      chatId: selectedId,
      draft,
      fromDraft,
      key,
      replyTarget,
      attachment: media,
    });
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

  const setInboxView = (value: InboxView) => {
    const next = new URLSearchParams();
    if (value !== "all") next.set("view", value);
    if (selectedId) next.set("conversation", selectedId);
    router.replace(next.size ? `/messages?${next}` : "/messages", {
      scroll: false,
    });
  };

  const answerInvitation = async (groupId: string, accept: boolean) => {
    await api.post(`/api/social/messages/g_${groupId}/details`, {
      action: "answer",
      accept,
    });
    await queryClient.invalidateQueries({ queryKey: ["message-inbox", actor] });
    if (accept) selectConversation(`g_${groupId}`);
  };

  const setChatPreferences = async (settings: {
    pinned?: boolean;
    muted?: boolean;
    marked_unread?: boolean;
  }) => {
    if (!selectedId) return;
    if (settings.marked_unread) thread.setAtBottom(false);
    await api.post(`/api/social/messages/${selectedId}/details`, {
      action: "settings",
      ...settings,
    });
    if (settings.marked_unread) closeConversation();
    else await loadConversation(true);
    await queryClient.invalidateQueries({ queryKey: ["message-inbox", actor] });
  };

  const reactToMessage = async (
    messageId: string,
    emoji: string,
    active: boolean,
  ) => {
    if (!selectedId) return;
    const { result } = await api.post<{ result: Message["reactions"] }>(
      `/api/social/messages/${selectedId}/details`,
      {
        action: "reaction",
        messageId,
        emoji,
        active,
      },
    );
    thread.updateMessage(messageId, (message) => ({
      ...message,
      reactions: result,
    }));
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
    if (message.attachment_kind && selectedId) {
      const response = await fetch(
        `/api/social/messages/${selectedId}/attachment/${message.id}?as=${encodeURIComponent(actor)}`,
      );
      if (!response.ok) throw new Error("This attachment is unavailable.");
      const form = new FormData();
      form.set("file", await response.blob(), "forwarded-media");
      form.set("body", message.body);
      form.set("kind", message.attachment_kind);
      await api.post(
        `/api/social/messages/${destination}/attachment/${clientId}`,
        form,
      );
    } else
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
    view,
    setInboxView,
    answerInvitation,
    setChatPreferences,
    reactToMessage,
    preferences: preference.data,
    query,
    setQuery,
    thread,
    selectedId,
    selectionPending:
      Boolean(selection && (userLoading || needsPersonaSwitch)) ||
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
    attachment,
    selectAttachment,
    clearAttachment,
    sendStatus:
      sendStatus?.attempt.chatId === selectedId ? sendStatus : undefined,
    retrySend: () =>
      sendStatus?.state === "failed"
        ? deliver(sendStatus.attempt)
        : Promise.resolve(),
    dismissSendStatus: () => setSendStatus(undefined),
    sendMessage: () => send(draft.trim(), true),
    sendMedia: async (url: string) => {
      const media = parseKlipyMedia(url);
      if (media)
        await send(
          withMediaPreview(media.url, media.previewUrl, media.kind),
          false,
        );
    },
  };
}
