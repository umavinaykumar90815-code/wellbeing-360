"use client";

import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Flame,
  LockKeyhole,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Sparkles,
  StopCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TrainingTier } from "@/app/generated/prisma/client";
import PostureVisual from "@/components/PostureVisual";
import {
  BreathingCadenceRing,
  TrainingVoiceCoach,
} from "@/components/TrainingPlayer";
import { PHYSICAL_SAFETY_DISCLAIMER, SESSIONS_TO_UNLOCK } from "@/lib/constants";

interface TrainingStepView {
  id: string;
  tier: TrainingTier;
  position: number;
  title: string;
  description: string;
  durationMinutes: number;
  isWarmup: boolean;
  isMandatory: boolean;
  sourceNote: string;
  safetyNote: string;
}

type TrainingStepsByTier = Record<TrainingTier, TrainingStepView[]>;
type CompletionCounts = Record<TrainingTier, number>;
type UnlockedTiers = Record<TrainingTier, boolean>;

interface TrainingResponse {
  programTitle: string;
  stepsByTier: TrainingStepsByTier;
  completionCounts: CompletionCounts;
  unlockedTiers: UnlockedTiers;
  consistency: {
    totalSessionsCompleted: number;
    activeDays: number;
    currentDayStreak: number;
  };
}

const tiers = [
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
] as const satisfies readonly TrainingTier[];

const tierTitles: Record<TrainingTier, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};

const tierDescriptions: Record<TrainingTier, string> = {
  BEGINNER: "Build a comfortable foundation with simple, supported movement.",
  INTERMEDIATE: "Explore balance and mobility with steady support nearby.",
  ADVANCED: "Move through a longer sequence at a pace that feels comfortable.",
};

function mediaSlug(title: string) {
  return title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function isBreathingStep(title: string) {
  const slug = mediaSlug(title);
  return (
    slug.includes("nadi-shodhana") ||
    slug.includes("shavasana") ||
    /\b(breathing|relaxation)\b/i.test(title)
  );
}

function breathingPhase(title: string, durationSeconds: number, remainingSeconds: number) {
  if (!isBreathingStep(title)) return null;
  const cyclePosition =
    Math.max(0, durationSeconds - remainingSeconds) % 14;

  if (cyclePosition < 4) return "Inhale 4 seconds";
  if (cyclePosition < 8) return "Hold 4 seconds";
  return "Exhale 6 seconds";
}

function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function stepDuration(step: TrainingStepView) {
  return step.durationMinutes * 60;
}

export default function StudentTrainingPage() {
  const [training, setTraining] = useState<TrainingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeTier, setActiveTier] = useState<TrainingTier | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [savingCompletion, setSavingCompletion] = useState(false);
  const completionInProgress = useRef(false);

  const fetchTraining = useCallback(async () => {
    const response = await fetch("/api/training", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const data = (await response.json()) as
      | TrainingResponse
      | { error?: string };

    if (!response.ok || !("stepsByTier" in data)) {
      throw new Error(
        "error" in data && data.error
          ? data.error
          : "Unable to load training steps.",
      );
    }

    return data;
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const data = await fetchTraining();
        if (active) setTraining(data);
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load training steps.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [fetchTraining]);

  const activeSteps = useMemo(
    () => (activeTier && training ? training.stepsByTier[activeTier] : []),
    [activeTier, training],
  );
  const currentStep = activeSteps[stepIndex];
  const nextStep = activeSteps[stepIndex + 1];

  const completeTier = useCallback(
    async (tier: TrainingTier) => {
      if (completionInProgress.current) return;
      completionInProgress.current = true;
      setPlaying(false);
      setSavingCompletion(true);
      setError("");

      try {
        const response = await fetch("/api/training/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ tier }),
        });
        const result = (await response.json()) as
          | {
              ok: true;
              completionCounts: CompletionCounts;
              unlockedTiers: UnlockedTiers;
            }
          | { error?: string };

        if (!response.ok || !("completionCounts" in result)) {
          throw new Error(
            "error" in result && result.error
              ? result.error
              : "Unable to save training completion.",
          );
        }

        setNotice(`${tierTitles[tier]} session complete. Nice work.`);
        setActiveTier(null);
        setTraining(await fetchTraining());
      } catch (completionError) {
        setError(
          completionError instanceof Error
            ? completionError.message
            : "Unable to save training completion.",
        );
      } finally {
        setSavingCompletion(false);
        completionInProgress.current = false;
      }
    },
    [fetchTraining],
  );

  const advanceStep = useCallback(() => {
    if (!activeTier || !currentStep) return;
    if (stepIndex + 1 < activeSteps.length) {
      const next = activeSteps[stepIndex + 1];
      setStepIndex((index) => index + 1);
      setRemainingSeconds(stepDuration(next));
      return;
    }
    void completeTier(activeTier);
  }, [activeTier, activeSteps, completeTier, currentStep, stepIndex]);

  useEffect(() => {
    if (!playing || !currentStep || !activeTier) return;

    const timeout = window.setTimeout(() => {
      if (remainingSeconds > 1) {
        setRemainingSeconds((seconds) => seconds - 1);
        return;
      }

      const followingStep = activeSteps[stepIndex + 1];
      if (followingStep) {
        setStepIndex((index) => index + 1);
        setRemainingSeconds(stepDuration(followingStep));
      } else {
        void completeTier(activeTier);
      }
    }, 1000);

    return () => window.clearTimeout(timeout);
  }, [
    activeSteps,
    activeTier,
    completeTier,
    currentStep,
    playing,
    remainingSeconds,
    stepIndex,
  ]);

  function startTier(tier: TrainingTier) {
    if (!training?.unlockedTiers[tier]) return;

    const steps = training.stepsByTier[tier];
    if (!steps.length || !steps[0]?.isWarmup || !steps[0].isMandatory) {
      setError("This tier is missing its mandatory joint-loosening warm-up.");
      return;
    }

    completionInProgress.current = false;
    setError("");
    setNotice("");
    setActiveTier(tier);
    setStepIndex(0);
    setRemainingSeconds(stepDuration(steps[0]));
    setPlaying(true);
  }

  function skipStep() {
    if (!currentStep || currentStep.isMandatory) return;
    advanceStep();
  }

  function endSession() {
    setPlaying(false);
    setActiveTier(null);
    setStepIndex(0);
    setRemainingSeconds(0);
    completionInProgress.current = false;
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-800">MOVE AT YOUR PACE</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">
            Guided training
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {training?.programTitle ?? "A gradual, tiered movement sequence"}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 self-start rounded-full border border-emerald-950/10 bg-white px-3 py-2 text-xs font-semibold text-slate-600 sm:self-auto">
          <Sparkles size={15} className="text-amber-500" />
          {SESSIONS_TO_UNLOCK} sessions to unlock the next tier
        </div>
      </div>

      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-4 sm:px-5">
        <ShieldAlert className="mt-0.5 shrink-0 text-amber-800" size={19} />
        <div>
          <p className="text-sm font-bold text-amber-950">Physical safety notice</p>
          <p className="mt-1 text-sm leading-6 text-amber-900/80">
            {PHYSICAL_SAFETY_DISCLAIMER} Use a comfortable modification, and ask a
            qualified instructor if you are unsure about a movement.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {tiers.map((tier) => (
            <div key={tier} className="h-56 animate-pulse rounded-3xl bg-white" />
          ))}
        </div>
      ) : training ? (
        <>
          <section
            aria-label="Private training consistency"
            className="mt-7 rounded-3xl border border-emerald-950/10 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  Your private progress
                </p>
                <h2 className="mt-1 text-xl font-semibold text-slate-950">
                  Training consistency
                </h2>
              </div>
              <p className="text-xs font-medium text-slate-500">
                Private to your account · No leaderboard
              </p>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <ConsistencyMetric
                icon={<CheckCircle2 size={17} />}
                label="Sessions completed"
                value={training.consistency.totalSessionsCompleted}
              />
              <ConsistencyMetric
                icon={<CalendarDays size={17} />}
                label="Active days"
                value={training.consistency.activeDays}
              />
              <ConsistencyMetric
                icon={<Flame size={17} />}
                label="Current day streak"
                value={training.consistency.currentDayStreak}
              />
            </div>
          </section>

          <section aria-label="Training tiers" className="mt-8 grid gap-4 md:grid-cols-3">
            {tiers.map((tier, index) => {
              const count = training.completionCounts[tier];
              const unlocked = training.unlockedTiers[tier];
              const progress = Math.min(100, (count / SESSIONS_TO_UNLOCK) * 100);

              return (
                <article
                  key={tier}
                  className={`rounded-3xl border p-5 shadow-sm ${
                    unlocked
                      ? "border-emerald-950/10 bg-white"
                      : "border-slate-200 bg-slate-50/80"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="grid size-11 place-items-center rounded-2xl bg-emerald-50 text-emerald-800">
                      {index === 0 ? <Sparkles size={20} /> : <ActivityIcon />}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
                        unlocked
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {unlocked ? <CheckCircle2 size={13} /> : <LockKeyhole size={13} />}
                      {unlocked ? "Unlocked" : "Locked"}
                    </span>
                  </div>
                  <h2 className="mt-4 text-xl font-semibold text-slate-950">
                    {tierTitles[tier]}
                  </h2>
                  <p className="mt-1 min-h-12 text-sm leading-6 text-slate-500">
                    {tierDescriptions[tier]}
                  </p>
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-600">
                        {count} / {SESSIONS_TO_UNLOCK} sessions
                      </span>
                      <span className="text-slate-400">{Math.round(progress)}%</span>
                    </div>
                    <div
                      className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
                      role="progressbar"
                      aria-label={`${tierTitles[tier]} progress`}
                      aria-valuemin={0}
                      aria-valuemax={SESSIONS_TO_UNLOCK}
                      aria-valuenow={Math.min(count, SESSIONS_TO_UNLOCK)}
                    >
                      <div
                        className="h-full rounded-full bg-emerald-700 transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!unlocked || savingCompletion}
                    onClick={() => startTier(tier)}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    {unlocked ? <Play size={16} /> : <LockKeyhole size={15} />}
                    {unlocked ? "Start session" : "Complete previous tier"}
                  </button>
                </article>
              );
            })}
          </section>

          {activeTier && currentStep && (
            <section
              aria-labelledby="player-title"
              className="mt-8 overflow-hidden rounded-[2rem] border border-emerald-950/10 bg-white shadow-sm"
            >
              <div className="flex flex-col gap-4 border-b border-slate-100 bg-[#fbfcf8] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                <div>
                  <button
                    type="button"
                    onClick={endSession}
                    className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
                  >
                    <ArrowLeft size={14} /> Exit player
                  </button>
                  <h2 id="player-title" className="text-xl font-semibold text-slate-950">
                    {tierTitles[activeTier]} session
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Step {stepIndex + 1} of {activeSteps.length}
                    {currentStep.isWarmup && " · Mandatory warm-up"}
                  </p>
                  <div className="mt-3">
                    <TrainingVoiceCoach
                      stepId={currentStep.id}
                      title={currentStep.title}
                      cue={currentStep.description}
                      isPlaying={playing}
                      breathingPhase={breathingPhase(
                        currentStep.title,
                        stepDuration(currentStep),
                        remainingSeconds,
                      )}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div
                    aria-live="polite"
                    aria-label={`${remainingSeconds} seconds remaining`}
                    className="inline-flex min-w-24 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 font-mono text-lg font-bold tabular-nums text-slate-900"
                  >
                    <Clock3 size={17} className="text-emerald-800" />
                    {formatClock(remainingSeconds)}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlaying((value) => !value)}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-900"
                  >
                    {playing ? <Pause size={16} /> : <Play size={16} />}
                    {playing ? "Pause" : "Resume"}
                  </button>
                  <button
                    type="button"
                    onClick={endSession}
                    className="grid size-11 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                    aria-label="End session"
                    title="End session"
                  >
                    <StopCircle size={18} />
                  </button>
                </div>
              </div>

              <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.05fr_0.95fr]">
                <div>
                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900">
                      {currentStep.durationMinutes} min
                    </span>
                    {currentStep.isMandatory ? (
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                        Mandatory
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                        Optional posture · follow instructor guidance
                      </span>
                    )}
                  </div>
                  <PostureVisual
                    key={currentStep.id}
                    mediaSlug={mediaSlug(currentStep.title)}
                    title={currentStep.title}
                    cue={currentStep.description}
                  />
                  <p className="mt-3 text-xs leading-5 text-slate-400">
                    {currentStep.sourceNote}
                  </p>
                </div>

                <div className="flex flex-col">
                  <div>
                    <p className="text-sm font-semibold text-emerald-800">
                      STEP {String(stepIndex + 1).padStart(2, "0")}
                    </p>
                    <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
                      {currentStep.title}
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-slate-600">
                      {currentStep.description}
                    </p>
                  </div>

                  {isBreathingStep(currentStep.title) && (
                    <BreathingCadenceRing
                      durationSeconds={stepDuration(currentStep)}
                      remainingSeconds={remainingSeconds}
                      isPlaying={playing}
                    />
                  )}

                  <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                    <div className="flex gap-2.5">
                      <ShieldAlert className="mt-0.5 shrink-0 text-amber-800" size={16} />
                      <p className="text-xs leading-5 text-amber-950/80">
                        {currentStep.safetyNote}
                      </p>
                    </div>
                  </div>

                  {nextStep && (
                    <div className="mt-5 rounded-2xl border border-slate-200 bg-[#fbfcf8] p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Up next
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-800">{nextStep.title}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {nextStep.durationMinutes} minutes
                          </p>
                        </div>
                        <ArrowRight size={17} className="shrink-0 text-emerald-800" />
                      </div>
                    </div>
                  )}

                  <div className="mt-auto flex flex-wrap gap-2 pt-6">
                    <button
                      type="button"
                      onClick={skipStep}
                      disabled={currentStep.isMandatory || savingCompletion}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <SkipForward size={16} />
                      {currentStep.isMandatory ? "Warm-up required" : "Skip Step"}
                    </button>
                    <button
                      type="button"
                      onClick={endSession}
                      disabled={savingCompletion}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-800 disabled:opacity-50"
                    >
                      <RotateCcw size={16} /> End Session
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Training content is not available right now.
        </div>
      )}
    </main>
  );
}

function ConsistencyMetric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-[#f7f8f3] px-4 py-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800">
        {icon}
      </span>
      <div>
        <p className="text-2xl font-semibold tabular-nums text-slate-950">
          {value}
        </p>
        <p className="text-xs font-medium text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function ActivityIcon() {
  return <Sparkles size={20} />;
}
