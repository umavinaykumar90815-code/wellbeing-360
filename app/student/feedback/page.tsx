"use client";

import { MessageCircle, Star } from "lucide-react";
import { useEffect, useState } from "react";
import type { FeedbackFocusTag } from "@/app/generated/prisma/client";
import { FEEDBACK_FOCUS_TAG_LABELS } from "@/lib/constants";

interface SessionOption {
  id: string;
  title: string;
  startsAt: string;
}

const focusTags = Object.keys(FEEDBACK_FOCUS_TAG_LABELS) as FeedbackFocusTag[];

export default function StudentFeedbackPage() {
  const [sessions, setSessions] = useState<SessionOption[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<FeedbackFocusTag[]>([]);
  const [comments, setComments] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/sessions", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
        const result = (await response.json()) as
          | SessionOption[]
          | { error?: string };
        if (!response.ok || !Array.isArray(result)) {
          throw new Error(
            !Array.isArray(result) && result.error
              ? result.error
              : "Unable to load sessions.",
          );
        }
        if (active) setSessions(result);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load sessions.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function toggleTag(tag: FeedbackFocusTag) {
    setSelectedTags((current) =>
      current.includes(tag)
        ? current.filter((value) => value !== tag)
        : [...current, tag],
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionId || null,
          rating,
          focusTags: selectedTags,
          comments: comments.trim() || null,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Unable to submit feedback.");
      }
      setRating(5);
      setSelectedTags([]);
      setComments("");
      setSessionId("");
      setNotice("Thank you. Your feedback was submitted.");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to submit feedback.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:px-6">
      <section className="rounded-[2rem] bg-[#e7f0e5] px-6 py-8 sm:px-10">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 text-xs font-bold text-emerald-900">
          <MessageCircle size={15} /> STUDENT FEEDBACK
        </p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">
          Help us improve the experience
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Feedback is not linked to your student account. Do not include
          sensitive personal or health information.
        </p>
      </section>

      <form onSubmit={submit} className="mt-7 space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <div>
          <label htmlFor="feedback-session" className="text-sm font-semibold text-slate-800">
            What is this feedback about?
          </label>
          <select
            id="feedback-session"
            value={sessionId}
            onChange={(event) => setSessionId(event.target.value)}
            disabled={loading}
            className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"
          >
            <option value="">General platform experience</option>
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>
                {session.title} — {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeZone: "Asia/Kolkata",
                }).format(new Date(session.startsAt))}
              </option>
            ))}
          </select>
        </div>

        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">Rating</legend>
          <div className="mt-2 flex gap-2">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRating(value)}
                aria-label={`${value} star${value === 1 ? "" : "s"}`}
                aria-pressed={rating === value}
                className="rounded-lg p-2 text-2xl focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                <Star
                  size={24}
                  fill={value <= rating ? "currentColor" : "none"}
                  className={value <= rating ? "text-amber-500" : "text-slate-300"}
                />
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            Focus areas <span className="font-normal text-slate-500">(optional)</span>
          </legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {focusTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                aria-pressed={selectedTags.includes(tag)}
                className={`rounded-full border px-3 py-2 text-sm font-medium ${
                  selectedTags.includes(tag)
                    ? "border-emerald-800 bg-emerald-100 text-emerald-950"
                    : "border-slate-200 text-slate-700 hover:border-emerald-300"
                }`}
              >
                {FEEDBACK_FOCUS_TAG_LABELS[tag]}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="feedback-comments" className="text-sm font-semibold text-slate-800">
            Comments <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <textarea
            id="feedback-comments"
            value={comments}
            onChange={(event) => setComments(event.target.value)}
            maxLength={2000}
            rows={5}
            className="mt-2 w-full resize-y rounded-xl border border-slate-200 px-3 py-3 text-sm"
            placeholder="Share a suggestion or what worked well."
          />
          <p className="mt-1 text-right text-xs text-slate-500">{comments.length}/2000</p>
        </div>

        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
        <button
          type="submit"
          disabled={sending || loading}
          className="w-full rounded-xl bg-emerald-800 px-4 py-3 font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
        >
          {sending ? "Submitting…" : "Submit feedback"}
        </button>
      </form>
    </main>
  );
}
