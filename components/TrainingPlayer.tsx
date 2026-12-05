"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

interface BreathingCadenceRingProps {
  durationSeconds: number;
  remainingSeconds: number;
  isPlaying: boolean;
}

const CYCLE_SECONDS = 14;
const RING_CIRCUMFERENCE = 2 * Math.PI * 68;
const subscribeToVoiceSupport = () => () => {};
const getVoiceSupport = () =>
  typeof window !== "undefined" && "speechSynthesis" in window;
const getServerVoiceSupport = () => false;

interface TrainingVoiceCoachProps {
  stepId: string;
  title: string;
  cue: string;
  isPlaying: boolean;
  breathingPhase: string | null;
}

export function TrainingVoiceCoach({
  stepId,
  title,
  cue,
  isPlaying,
  breathingPhase,
}: TrainingVoiceCoachProps) {
  const [enabled, setEnabled] = useState(false);
  const supported = useSyncExternalStore(
    subscribeToVoiceSupport,
    getVoiceSupport,
    getServerVoiceSupport,
  );
  const previousStepId = useRef<string | null>(null);
  const previousPhase = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!enabled || !supported || !isPlaying) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }

    const utterance = new SpeechSynthesisUtterance(`${title}. ${cue}`);
    utterance.lang = "en-IN";
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);

    return () => window.speechSynthesis.cancel();
  }, [cue, enabled, isPlaying, stepId, supported, title]);

  useEffect(() => {
    if (previousStepId.current !== stepId) {
      previousStepId.current = stepId;
      previousPhase.current = null;
    }

    if (!enabled || !supported || !isPlaying || !breathingPhase) {
      previousPhase.current = null;
      return;
    }

    if (previousPhase.current === breathingPhase) return;
    previousPhase.current = breathingPhase;

    const utterance = new SpeechSynthesisUtterance(breathingPhase);
    utterance.lang = "en-IN";
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }, [breathingPhase, enabled, isPlaying, stepId, supported]);

  function toggleVoiceGuidance() {
    if (enabled && supported) window.speechSynthesis.cancel();
    setEnabled((current) => !current);
  }

  return (
    <button
      type="button"
      onClick={toggleVoiceGuidance}
      disabled={!supported}
      aria-pressed={enabled}
      title={
        supported
          ? "Toggle spoken training guidance"
          : "Voice guidance is not supported in this browser"
      }
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
        enabled
          ? "border-emerald-800 bg-emerald-800 text-white"
          : "border-slate-200 bg-white text-slate-700 hover:bg-emerald-50"
      }`}
    >
      {enabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
      {supported
        ? `Voice Guidance ${enabled ? "On" : "Off"}`
        : "Voice Guidance unavailable"}
    </button>
  );
}

export function BreathingCadenceRing({
  durationSeconds,
  remainingSeconds,
  isPlaying,
}: BreathingCadenceRingProps) {
  const elapsedSeconds = Math.max(0, durationSeconds - remainingSeconds);
  const cyclePosition = elapsedSeconds % CYCLE_SECONDS;
  const phase =
    cyclePosition < 4
      ? "Inhale"
      : cyclePosition < 8
        ? "Hold"
        : "Exhale";
  const phaseSecondsRemaining =
    phase === "Inhale"
      ? 4 - cyclePosition
      : phase === "Hold"
        ? 8 - cyclePosition
        : 14 - cyclePosition;
  const scale =
    phase === "Inhale"
      ? 0.84 + (cyclePosition / 4) * 0.16
      : phase === "Hold"
        ? 1
        : 1 - ((cyclePosition - 8) / 6) * 0.16;
  const strokeOffset =
    RING_CIRCUMFERENCE * (1 - cyclePosition / CYCLE_SECONDS);

  return (
    <div className="mt-6 flex flex-col items-center rounded-3xl border border-emerald-100 bg-emerald-50/60 px-5 py-6 text-center">
      <div
        role="img"
        aria-label={`${phase} for ${phaseSecondsRemaining} seconds. Breathing cadence: inhale 4 seconds, hold 4 seconds, exhale 6 seconds.`}
        className="relative size-44"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 180 180"
          className="size-full overflow-visible"
        >
          <circle
            cx="90"
            cy="90"
            r="68"
            fill="none"
            stroke="#d1e8dc"
            strokeWidth="8"
          />
          <circle
            cx="90"
            cy="90"
            r="68"
            fill="none"
            stroke="#087653"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={strokeOffset}
            transform="rotate(-90 90 90)"
            style={{
              transition: isPlaying ? "stroke-dashoffset 950ms linear" : "none",
            }}
          />
          <g
            style={{
              transform: `scale(${scale})`,
              transformOrigin: "90px 90px",
              transition: isPlaying ? "transform 950ms ease-in-out" : "none",
            }}
          >
            <circle
              cx="90"
              cy="90"
              r="55"
              fill="#ffffff"
              stroke="#b8d8c6"
              strokeWidth="1.5"
            />
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-800">
            {phase}
          </span>
          <span className="mt-1 font-mono text-4xl font-semibold tabular-nums text-slate-950">
            {phaseSecondsRemaining}
          </span>
          <span className="mt-0.5 text-xs font-medium text-slate-500">seconds</span>
        </div>
      </div>
      <p className="mt-4 text-sm font-semibold text-slate-800">
        Inhale 4s <span className="text-emerald-700">•</span> Hold 4s{" "}
        <span className="text-emerald-700">•</span> Exhale 6s
      </p>
      <p className="mt-1 text-xs text-slate-500">
        {isPlaying ? "Follow the ring at a comfortable pace." : "Paused with your session timer."}
      </p>
    </div>
  );
}
