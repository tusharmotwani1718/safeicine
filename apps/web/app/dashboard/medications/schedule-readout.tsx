"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { selectLocalHindiVoice } from "@/lib/medications/schedule-readout";

type Playback = {
  synthesis: SpeechSynthesis;
  utterance?: SpeechSynthesisUtterance;
};

const playbackMessages = {
  unsupported: [
    "Audio is unavailable in this browser.",
    "इस ब्राउज़र में सुनने की सुविधा उपलब्ध नहीं है।",
  ],
  voice: [
    "To listen, enable an on-device Hindi voice and try again.",
    "सुनने के लिए इस डिवाइस पर हिंदी आवाज़ चालू करें और फिर कोशिश करें।",
  ],
  failed: [
    "Couldn’t play the schedule. Try again.",
    "समय-सारणी सुनाई नहीं जा सकी। फिर कोशिश करें।",
  ],
};

export function ScheduleReadout({ lines }: { lines: readonly string[] }) {
  const statusId = useId();
  const canPlay = lines.length > 0;
  const active = useRef<Playback | null>(null);
  const [playing, setPlaying] = useState<readonly string[] | null>(null);
  const [notice, setNotice] = useState<{
    lines: readonly string[];
    code: keyof typeof playbackMessages;
  } | null>(null);

  useEffect(() => {
    // Some browsers populate the voice list asynchronously on the first call.
    if (canPlay) window.speechSynthesis?.getVoices();
  }, [canPlay]);

  useLayoutEffect(
    () => () => {
      const playback = active.current;
      if (playback) {
        active.current = null;
        playback.synthesis.cancel();
        setPlaying(null);
      }
    },
    [lines],
  );

  function togglePlayback() {
    if (active.current) {
      const { synthesis } = active.current;
      active.current = null;
      synthesis.cancel();
      setPlaying(null);
      return;
    }

    const synthesis = window.speechSynthesis;
    if (!synthesis || !window.SpeechSynthesisUtterance) {
      setNotice({ lines, code: "unsupported" });
      return;
    }

    const voice = selectLocalHindiVoice(synthesis.getVoices());
    if (!voice) {
      setNotice({ lines, code: "voice" });
      return;
    }

    const playback: Playback = { synthesis };
    active.current = playback;
    setNotice(null);
    setPlaying(lines);

    const speakLine = (index: number) => {
      if (active.current !== playback) return;
      const line = lines[index];
      if (!line) {
        active.current = null;
        setPlaying(null);
        return;
      }

      function fail() {
        if (active.current !== playback) return;
        active.current = null;
        setPlaying(null);
        setNotice({ lines, code: "failed" });
      }

      const utterance = new SpeechSynthesisUtterance(line);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 0.9;
      utterance.onend = () => speakLine(index + 1);
      utterance.onerror = fail;
      playback.utterance = utterance;
      try {
        synthesis.speak(utterance);
      } catch {
        fail();
      }
    };

    speakLine(0);
  }

  const isPlaying = playing === lines;
  const message = !canPlay
    ? [
        "Use Review entry below to verify at least one medicine before listening.",
        "सुनने के लिए नीचे ‘प्रविष्टि देखें’ से कम से कम एक दवा की ज़रूरी जानकारी की पुष्टि करें।",
      ]
    : notice?.lines === lines
      ? playbackMessages[notice.code]
      : null;

  return (
    <div className="grid justify-items-start gap-2">
      <button
        type="button"
        disabled={!canPlay}
        aria-describedby={!canPlay ? statusId : undefined}
        onClick={togglePlayback}
        className="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white enabled:hover:bg-teal-900 disabled:opacity-50"
      >
        {isPlaying ? "Stop audio" : "Listen in Hindi"}{" "}
        <span lang="hi">{isPlaying ? "/ आवाज़ रोकें" : "/ हिंदी में सुनें"}</span>
      </button>
      <div
        id={statusId}
        role="status"
        className="text-sm text-muted-foreground"
      >
        {message && (
          <>
            {message[0]} <span lang="hi">/ {message[1]}</span>
          </>
        )}
      </div>
    </div>
  );
}
