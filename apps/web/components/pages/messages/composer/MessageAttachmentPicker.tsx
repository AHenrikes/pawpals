import { useRef } from "react";
import { Paperclip } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  messageAttachmentLimit,
  messageImageTypes,
} from "@/lib/uploads/messageAttachments";

export default function MessageAttachmentPicker({
  disabled,
  select,
  onError,
}: Readonly<{
  disabled: boolean;
  select: (file: File, kind: "image") => void;
  onError: (message: string) => void;
}>) {
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={fileInput}
        hidden
        type="file"
        accept={messageImageTypes.join(",")}
        disabled={disabled}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file || disabled) return;
          if (
            !messageImageTypes.includes(file.type) ||
            !file.size ||
            file.size > messageAttachmentLimit
          ) {
            onError("Choose a JPEG, PNG, GIF or WebP image up to 4 MB.");
            return;
          }
          onError("");
          select(file, "image");
        }}
      />

      <Button
        type="button"
        size="icon"
        variant="none"
        aria-label="Attach an image"
        onClick={() => fileInput.current?.click()}
        disabled={disabled}
        className="shrink-0 hover:text-text"
      >
        <Paperclip aria-hidden="true" />
      </Button>
    </>
  );
}
