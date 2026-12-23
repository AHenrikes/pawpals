import { useCallback, useEffect, useRef, useState } from "react";
import {
  messageAttachmentLimit,
  messageRecordingTypes,
} from "@/lib/uploads/messageAttachments";

type Mode = keyof typeof messageRecordingTypes;
type Capture = {
  stream?: MediaStream;
  recorder?: MediaRecorder;
  timeout?: number;
};
type Press = {
  input: number | string;
  timeout: number;
  held: boolean;
};
type RecordingState = {
  message: string;
  busy?: boolean;
  camera?: MediaStream;
};

const holdDelay = 300;
const maximumDuration = { voice: 120_000, video: 30_000 };

function stopTracks(stream?: MediaStream) {
  stream?.getTracks().forEach((track) => track.stop());
}

function stopCapture(capture?: Capture) {
  window.clearTimeout(capture?.timeout);
  if (capture?.recorder && capture.recorder.state !== "inactive") {
    capture.recorder.stop();
  }
  stopTracks(capture?.stream);
}

export function useMessageRecording(
  disabled: boolean,
  select: (file: File, kind: Mode) => void,
  onStart: () => void,
) {
  const [mode, setMode] = useState<Mode>("voice");
  const [state, setState] = useState<RecordingState>({ message: "" });
  const press = useRef<Press | null>(null);
  const capture = useRef<Capture | undefined>(undefined);
  const device = mode === "voice" ? "microphone" : "camera and microphone";

  const discard = useCallback(() => {
    window.clearTimeout(press.current?.timeout);
    press.current = null;
    const active = capture.current;
    capture.current = undefined;
    stopCapture(active);
  }, []);

  const cancel = useCallback(() => {
    if (!press.current && !capture.current) return;
    discard();
    setState({ message: "" });
  }, [discard]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) cancel();
    };
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      discard();
    };
  }, [cancel, discard]);

  useEffect(() => {
    if (disabled) cancel();
  }, [cancel, disabled]);

  const start = async () => {
    if (!window.isSecureContext) {
      setState({ message: "Open Pawpals over HTTPS to record." });
      return;
    }
    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setState({ message: "Recording is unavailable in this browser." });
      return;
    }

    onStart();
    const active: Capture = {};
    capture.current = active;
    setState({ busy: true, message: `Waiting for ${device} access…` });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video:
          mode === "video"
            ? {
                facingMode: "user",
                width: { ideal: 640 },
                height: { ideal: 480 },
              }
            : false,
      });
      if (capture.current !== active) {
        // The user can release the button before answering the permission prompt.
        stopTracks(stream);
        return;
      }
      active.stream = stream;
      const formats: readonly string[] = messageRecordingTypes[mode];
      const mimeType = formats.find((type) =>
        MediaRecorder.isTypeSupported?.(type),
      );
      const recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 64_000,
        videoBitsPerSecond: mode === "video" ? 800_000 : undefined,
      });
      active.recorder = recorder;
      const chunks: Blob[] = [];
      let size = 0;
      let tooLarge = false;
      recorder.ondataavailable = ({ data }) => {
        if (capture.current !== active || !data.size || tooLarge) return;
        size += data.size;
        tooLarge = size > messageAttachmentLimit;
        if (tooLarge) stopCapture(active);
        else chunks.push(data);
      };
      recorder.onerror = () => {
        if (capture.current !== active) return;
        discard();
        setState({ message: "Recording failed. Try again." });
      };
      recorder.onstop = () => {
        stopCapture(active);
        if (capture.current !== active) return;
        capture.current = undefined;
        const type = (chunks[0]?.type || recorder.mimeType || mimeType || "")
          .split(";")[0]!
          .trim()
          .toLowerCase();
        if (tooLarge) {
          setState({
            message: "The recording exceeded 4 MB. Try a shorter recording.",
          });
        } else if (!chunks.length) {
          setState({
            message: "Nothing was recorded. Hold the button a little longer.",
          });
        } else if (!formats.includes(type)) {
          setState({
            message: "This browser recorded in an unsupported format.",
          });
        } else {
          const filename = mode === "voice" ? "voice-note" : "video";
          select(
            new File(chunks, `${filename}.${type.split("/")[1]}`, { type }),
            mode,
          );
          setState({ message: "" });
        }
      };
      recorder.start(1000);
      active.timeout = window.setTimeout(
        () => stopCapture(active),
        maximumDuration[mode],
      );
      setState({
        busy: true,
        message: "Recording… Release to preview.",
        camera: mode === "video" ? stream : undefined,
      });
    } catch (error) {
      if (capture.current !== active) return;
      capture.current = undefined;
      stopCapture(active);
      setState({
        message: active.stream
          ? "Could not start recording. Try again."
          : error instanceof DOMException && error.name === "NotAllowedError"
            ? `Allow ${device} access in your browser and try again.`
            : `Could not access your ${device}.`,
      });
    }
  };

  const switchMode = () => {
    if (disabled || press.current || capture.current) return;
    setMode(mode === "voice" ? "video" : "voice");
    setState({ message: "" });
  };

  const begin = (input: Press["input"]) => {
    if (disabled || press.current || capture.current) return false;
    const next = {
      input,
      held: false,
      timeout: window.setTimeout(() => {
        next.held = true;
        void start();
      }, holdDelay),
    };
    press.current = next;
    return true;
  };

  const release = (input: Press["input"], canSwitch = true) => {
    const current = press.current;
    if (current?.input !== input) return;
    window.clearTimeout(current.timeout);
    press.current = null;
    if (!current.held) {
      if (canSwitch) switchMode();
    } else if (capture.current?.recorder) {
      stopCapture(capture.current);
      setState({ busy: true, message: "Preparing recording…" });
    } else if (capture.current) {
      capture.current = undefined;
      setState({ message: "After allowing access, hold again to record." });
    }
  };

  return {
    mode,
    state,
    begin,
    release,
    switchMode,
    cancelPress: (input: Press["input"]) => {
      if (press.current?.input === input) cancel();
    },
  };
}
