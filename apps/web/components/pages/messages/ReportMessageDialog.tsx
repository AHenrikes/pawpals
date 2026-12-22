import { useId, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@repo/ui/dialog";
import { Textarea } from "@repo/ui/textarea";
import { Button } from "@repo/ui/button";
import { api } from "@/lib/api/api-client";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { toast } from "@repo/ui/sonner";

export default function ReportMessageDialog({
  chatId,
  messageId,
  close,
}: Readonly<{
  chatId: string;
  messageId: string;
  close: () => void;
}>) {
  const id = useId();
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogTitle>Report message</DialogTitle>
        <DialogDescription>
          The selected message and your reason will be shared with the
          moderation team.
        </DialogDescription>
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || !details.trim()) return;
            setBusy(true);
            setError("");
            try {
              await api.post(`/api/social/messages/${chatId}/details`, {
                action: "report",
                messageId,
                details: details.trim(),
              });
              toast.success("Message report submitted");
              close();
            } catch (cause) {
              setError(getErrorMessage(cause));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label htmlFor={id}>What happened?</label>
          <Textarea
            id={id}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            required
            maxLength={500}
            disabled={busy}
          />
          {error && <p role="alert">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={busy || !details.trim()}
            >
              {busy ? "Sending…" : "Submit report"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
