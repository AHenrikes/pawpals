import { useId } from "react";
import { CameraIcon } from "lucide-react";
import { FaMicrophone } from "react-icons/fa6";
import { Button } from "@repo/ui/button";
import type { useMessageRecording } from "@/hooks/social/messages/useMessageRecording";

export default function MessageRecordButton({
  disabled,
  recording,
}: Readonly<{
  disabled: boolean;
  recording: ReturnType<typeof useMessageRecording>;
}>) {
  const hintId = useId();
  const voice = recording.mode === "voice";

  const cancelKeyboardPress = () => {
    recording.cancelPress(" ");
    recording.cancelPress("Enter");
  };

  return (
    <>
      <Button
        type="button"
        size="icon"
        variant="primary"
        disabled={disabled}
        aria-label={voice ? "Record voice note" : "Record video"}
        aria-describedby={hintId}
        title={
          voice
            ? "Hold to record. Tap for camera."
            : "Hold to record. Tap for microphone."
        }
        className="shrink-0 rounded-full touch-none select-none hover:text-text active:bg-secondary [-webkit-touch-callout:none] [-webkit-user-select:none]"
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (
            event.isPrimary &&
            event.button === 0 &&
            recording.begin(event.pointerId)
          ) {
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }}
        onPointerUp={(event) => {
          const { left, right, top, bottom } =
            event.currentTarget.getBoundingClientRect();
          recording.release(
            event.pointerId,
            event.clientX >= left &&
              event.clientX <= right &&
              event.clientY >= top &&
              event.clientY <= bottom,
          );
        }}
        onPointerCancel={(event) => recording.cancelPress(event.pointerId)}
        onLostPointerCapture={(event) => recording.cancelPress(event.pointerId)}
        onKeyDown={(event) => {
          if (event.key === "Escape") cancelKeyboardPress();
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            if (!event.repeat) recording.begin(event.key);
          }
        }}
        onKeyUp={(event) => {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            recording.release(event.key);
          }
        }}
        onBlur={cancelKeyboardPress}
        onClick={(event) => {
          if (event.detail === 0) recording.switchMode();
        }}
      >
        {voice ? (
          <FaMicrophone aria-hidden="true" />
        ) : (
          <CameraIcon aria-hidden="true" />
        )}
      </Button>

      <span id={hintId} className="sr-only">
        Tap or press Space or Enter to switch modes. Hold to record and release
        to preview. Press Escape to discard while recording with the keyboard.
      </span>
    </>
  );
}
