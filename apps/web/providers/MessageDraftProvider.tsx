"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
  type SetStateAction,
} from "react";

type PendingSend = { body: string; clientId: string };

type MessageDraftContext = {
  drafts: Record<string, string>;
  updateDraft: (scope: string, value: SetStateAction<string>) => void;
  beginSend: (key: string, body: string, makeId: () => string) => string;
  finishSend: (key: string, clientId: string) => void;
};

const DraftContext = createContext<MessageDraftContext | null>(null);

export function MessageDraftProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const pending = useRef(new Map<string, PendingSend>());

  const updateDraft = useCallback(
    (scope: string, value: SetStateAction<string>) => {
      setDrafts((current) => {
        const next =
          typeof value === "function" ? value(current[scope] ?? "") : value;
        if (next === (current[scope] ?? "")) return current;
        if (next) return { ...current, [scope]: next };
        const nextDrafts = { ...current };
        delete nextDrafts[scope];
        return nextDrafts;
      });
    },
    [],
  );

  const beginSend = useCallback(
    (key: string, body: string, makeId: () => string) => {
      const existing = pending.current.get(key);
      if (existing?.body === body) return existing.clientId;
      const clientId = makeId();
      pending.current.set(key, { body, clientId });
      return clientId;
    },
    [],
  );

  const finishSend = useCallback((key: string, clientId: string) => {
    if (pending.current.get(key)?.clientId === clientId)
      pending.current.delete(key);
  }, []);

  return (
    <DraftContext.Provider
      value={{ drafts, updateDraft, beginSend, finishSend }}
    >
      {children}
    </DraftContext.Provider>
  );
}

export function useMessageDrafts() {
  const drafts = useContext(DraftContext);
  if (!drafts) throw new Error("Message drafts require MessageDraftProvider.");
  return drafts;
}
