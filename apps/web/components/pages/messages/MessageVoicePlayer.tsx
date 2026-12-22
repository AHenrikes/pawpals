import { Download, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/lib/utils";
import { useHasEnteredView } from "./media-picker/useHasEnteredView";

const barCount = 36;
const emptyWaveform = Array.from({ length: barCount }, () => 0);

function getWaveform(buffer: AudioBuffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
    buffer.getChannelData(index),
  );
  const peaks = emptyWaveform.map((_, index) => {
    const start = Math.floor((index / barCount) * buffer.length);
    const end = Math.floor(((index + 1) / barCount) * buffer.length);
    const stride = Math.max(1, Math.floor((end - start) / 512));
    let peak = 0;
    for (const samples of channels) {
      for (let sample = start; sample < end; sample += stride) {
        peak = Math.max(peak, Math.abs(samples[sample]!));
      }
    }
    return peak;
  });
  const maxPeak = Math.max(0.01, ...peaks);
  return peaks.map((peak) => Math.sqrt(peak / maxPeak));
}

function formatDuration(seconds: number) {
  const wholeSeconds = Math.floor(seconds);
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

export default function MessageVoicePlayer({ url }: Readonly<{ url: string }>) {
  const audio = useRef<HTMLAudioElement>(null);
  const { ref, hasEnteredView } = useHasEnteredView<HTMLDivElement>();
  const [recording, setRecording] = useState<{
    source: string;
    duration: number;
    peaks: number[];
  }>();
  const [duration, setDuration] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = audio.current;
    return () => element?.pause();
  }, []);

  useEffect(() => {
    if (!hasEnteredView || typeof OfflineAudioContext === "undefined") return;
    const controller = new AbortController();
    let source: string | undefined;
    async function readWaveform() {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) return;
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const context = new OfflineAudioContext(1, 1, 16000);
      const decoded = await context.decodeAudioData(await blob.arrayBuffer());
      if (controller.signal.aborted) return;
      source = URL.createObjectURL(blob);
      setRecording({
        source,
        duration: decoded.duration,
        peaks: getWaveform(decoded),
      });
    }
    // Audio can still play through the media element if waveform decoding fails.
    void readWaveform().catch(() => undefined);
    return () => {
      controller.abort();
      if (source) URL.revokeObjectURL(source);
    };
  }, [hasEnteredView, url]);

  const length = duration || recording?.duration || 0;
  const position = Math.min(elapsed, length);
  const progress = length ? position / length : 0;
  const prepareAudio = (element: HTMLAudioElement) => {
    if (!element.src) element.src = recording?.source ?? url;
  };

  return (
    <div ref={ref} className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <audio
        ref={audio}
        preload="none"
        onDurationChange={(event) => {
          const value = event.currentTarget.duration;
          setDuration(Number.isFinite(value) ? value : 0);
        }}
        onTimeUpdate={(event) => setElapsed(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          setFailed(true);
        }}
      />
      <Button
        type="button"
        variant="primary"
        size="icon-lg"
        className="rounded-full"
        aria-label={playing ? "Pause voice note" : "Play voice note"}
        onClick={() => {
          const element = audio.current;
          if (!element) return;
          if (!element.paused) {
            element.pause();
            return;
          }
          setFailed(false);
          prepareAudio(element);
          if (element.error) element.load();
          void element.play().catch((error: unknown) => {
            if (error instanceof DOMException && error.name === "AbortError")
              return;
            setPlaying(false);
            setFailed(true);
          });
        }}
      >
        {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
      </Button>

      <div className="relative min-w-0 flex-1 rounded-lg focus-within:outline-2 focus-within:outline-ring forced-colors:focus-within:outline-[Highlight]">
        <div aria-hidden="true" className="flex h-7 items-center gap-px px-1">
          {(recording?.peaks ?? emptyWaveform).map((peak, index) => (
            <span
              key={index}
              className={cn(
                "flex-1 rounded-full forced-colors:[forced-color-adjust:none]",
                (index + 1) / barCount <= progress
                  ? "bg-primary forced-colors:bg-[Highlight]"
                  : "bg-text-muted/70 forced-colors:bg-[CanvasText]",
              )}
              style={{ height: `${3 + 24 * peak}px` }}
            />
          ))}
        </div>
        <span
          aria-hidden="true"
          className="block px-1 text-xs leading-4 text-text-muted tabular-nums"
        >
          {length ? formatDuration(elapsed || length) : "–:––"}
        </span>
        <input
          type="range"
          min={0}
          max={length || 1}
          step={0.01}
          value={position}
          disabled={!length}
          aria-label="Voice note position"
          aria-valuetext={`${formatDuration(position)} of ${formatDuration(length)}`}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          onChange={(event) => {
            const element = audio.current;
            if (!element) return;
            prepareAudio(element);
            const seconds = event.currentTarget.valueAsNumber;
            element.currentTime = seconds;
            setElapsed(seconds);
          }}
        />
      </div>

      <Button asChild size="icon-lg" variant="ghost" className="rounded-full">
        <a href={`${url}&download=1`} aria-label="Download voice note">
          <Download aria-hidden="true" className="size-4" />
        </a>
      </Button>

      {failed && (
        <output className="basis-full text-xs text-text-muted">
          Could not play the voice note. Try again.
        </output>
      )}
    </div>
  );
}
