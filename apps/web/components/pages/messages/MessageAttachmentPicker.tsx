import { useEffect, useRef, useState } from "react";
import { Mic, Paperclip, Square, X } from "lucide-react";
import { Button } from "@repo/ui/button";
import type { AttachmentDraft } from "./useMessagesPage";

const imageTypes = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const audioTypes = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];
const sizeLimit = 4 * 1024 * 1024;

export default function MessageAttachmentPicker({
  disabled,
  select,
}: Readonly<{
  disabled: boolean;
  select: (file: File, kind: AttachmentDraft["kind"]) => void;
}>) {
  const fileInput = useRef<HTMLInputElement>(null);
  const active = useRef(true);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const discarded = useRef(false);
  const [recording, setRecording] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      window.clearTimeout(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const stop = (discard = false) => {
    discarded.current = discard;
    if (recorder.current?.state === "recording") recorder.current.stop();
  };

  const record = async () => {
    if (waiting || recording || disabled) return;
    const mimeType =
      typeof MediaRecorder !== "undefined" &&
      audioTypes.find((value) => MediaRecorder.isTypeSupported(value));
    if (!mimeType || !navigator.mediaDevices?.getUserMedia) {
      setError("Voice recording is unavailable in this browser.");
      return;
    }
    setWaiting(true);
    setError("");
    try {
      const microphone = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      if (!active.current) {
        microphone.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = microphone;
      const next = new MediaRecorder(microphone, {
        mimeType,
        audioBitsPerSecond: 64_000,
      });
      recorder.current = next;
      discarded.current = false;
      let size = 0;
      const chunks: Blob[] = [];
      next.ondataavailable = ({ data }) => {
        if (discarded.current || !data.size) return;
        size += data.size;
        if (size > sizeLimit) {
          stop(true);
          if (active.current) setError("The voice note exceeded 4 MB.");
        } else chunks.push(data);
      };
      next.onerror = () => {
        discarded.current = true;
        if (active.current) setError("Recording failed. Try again.");
      };
      next.onstop = () => {
        window.clearTimeout(timer.current);
        microphone.getTracks().forEach((track) => track.stop());
        stream.current = null;
        recorder.current = null;
        if (!active.current) return;
        setRecording(false);
        if (!discarded.current && chunks.length) {
          const type = mimeType.split(";")[0]!;
          select(
            new File(chunks, `voice-note.${type.split("/")[1]}`, { type }),
            "voice",
          );
        }
      };
      next.start(1000);
      setRecording(true);
      timer.current = window.setTimeout(() => stop(), 120_000);
    } catch {
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      if (active.current)
        setError(
          "Could not access a microphone. Check your browser permissions.",
        );
    } finally {
      if (active.current) setWaiting(false);
    }
  };

  return (
    <>
      <div className="flex shrink-0 gap-1">
        <input
          ref={fileInput}
          hidden
          type="file"
          accept={imageTypes.join(",")}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            if (
              !imageTypes.includes(file.type) ||
              !file.size ||
              file.size > sizeLimit
            ) {
              setError("Choose a JPEG, PNG, GIF or WebP image up to 4 MB.");
              return;
            }
            setError("");
            select(file, "image");
          }}
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-11"
          aria-label="Attach an image"
          onClick={() => fileInput.current?.click()}
          disabled={disabled || recording || waiting}
        >
          <Paperclip aria-hidden="true" />
        </Button>

        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-11"
          aria-label={recording ? "Stop recording" : "Record voice note"}
          disabled={disabled || waiting}
          onClick={() => (recording ? stop() : void record())}
        >
          {recording ? (
            <Square aria-hidden="true" />
          ) : (
            <Mic aria-hidden="true" />
          )}
        </Button>

        {recording && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-11"
            aria-label="Discard recording"
            onClick={() => stop(true)}
          >
            <X aria-hidden="true" />
          </Button>
        )}
      </div>

      {recording && (
        <output className="text-sm">
          Recording voice note · up to 2 minutes
        </output>
      )}

      {waiting && (
        <output className="text-sm">
          Waiting for microphone permission…
        </output>
      )}

      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
    </>
  );
}
