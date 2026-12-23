"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Drawer, DrawerContent, DrawerTitle } from "@repo/ui/drawer";
import useIsMobile from "@/hooks/useIsMobile";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { conversationNoteKey } from "@/lib/helpers/safeStorage";
import { useUser } from "@/providers/UserProvider";
import type { Conversation, Message } from "@/types/messages";
import DirectConversationInfo from "./DirectConversationInfo";
import GroupConversationInfo from "./GroupConversationInfo";

export default function ConversationInfoPanel({
  selected,
  messages = [],
  open,
  onClose,
  onLeaveGroup,
  onGroupUpdated,
  container,
}: Readonly<{
  selected?: Conversation;
  messages?: Message[];
  open: boolean;
  onClose: () => void;
  onLeaveGroup?: () => void;
  onGroupUpdated?: () => void;
  container?: HTMLElement | null;
}>) {
  const { account, currentFursona } = useUser();
  const isMobile = useIsMobile();
  const isLarge = useMediaQuery("(min-width: 1400px)");
  const reducedMotion = useReducedMotion();
  const visible = Boolean(open && selected && account && currentFursona);
  const content =
    visible &&
    selected &&
    account &&
    currentFursona &&
    (selected.id.startsWith("g_") ? (
      <GroupConversationInfo
        key={`${account.id}:${currentFursona.id}:${selected.id}`}
        conversation={selected}
        messages={messages}
        onGroupUpdated={onGroupUpdated}
        onClose={onClose}
        onLeaveGroup={() => {
          onClose();
          (onLeaveGroup ?? onClose)();
        }}
      />
    ) : (
      <DirectConversationInfo
        key={`${account.id}:${currentFursona.id}:${selected.id}`}
        selected={selected}
        messages={messages}
        noteKey={conversationNoteKey(
          account.id,
          currentFursona.id,
          selected.id,
        )}
        onClose={onClose}
      />
    ));

  if (isLarge) {
    return (
      <AnimatePresence initial={false} mode="popLayout">
        {visible && (
          <motion.aside
            key="conversation-info"
            layout="size"
            aria-label="Conversation information"
            initial={reducedMotion ? false : { opacity: 0, x: "100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: "100%" }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.24, ease: [0.32, 0.72, 0, 1] }
            }
            className="flex flex-col shrink-0 m-2 w-88 h-[calc(100%-1rem)] bg-secondary-dim text-text border border-border rounded-lg overflow-y-scroll scrollbar-hide"
          >
            {content}
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  return (
    <Drawer
      container={container}
      direction={isMobile ? "bottom" : "right"}
      noBodyStyles
      open={visible}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DrawerContent
        overlayClassName="absolute"
        showHandle={false}
        className="absolute h-auto w-full max-w-full min-w-86 md:m-3 border-border bg-secondary-dim text-foreground overflow-y-auto overscroll-contain scrollbar-hide md:right-4  md:w-96 md:rounded-xl md:border"
      >
        <DrawerTitle className="sr-only">Conversation information</DrawerTitle>
        {content}
      </DrawerContent>
    </Drawer>
  );
}
