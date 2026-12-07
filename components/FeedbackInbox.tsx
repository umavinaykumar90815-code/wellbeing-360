"use client";

import { useEffect, useState } from "react";
import type { FeedbackFocusTag } from "@/app/generated/prisma/client";
import { FEEDBACK_FOCUS_TAG_LABELS } from "@/lib/constants";

interface FeedbackEntry {
  id: string;
  rating: number;
  focusTags: FeedbackFocusTag[];
  comments: string | null;
  submittedAt: string;
  sessionTitle: string;
}

export default function FeedbackInbox() {
  const [entries, setEntries] = useState<FeedbackEntry[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/feedback", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
        const result = (await response.json()) as
          | FeedbackEntry[]
          | { error?: string };
        if (!response.ok || !Array.isArray(result)) {
          throw new Error(
            !Array.isArray(result) && result.error
              ? result.error
              : "Unable to load feedback.",
          );
        }
        if (active) setEntries(result);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load feedback.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="mt-7 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-slate-950">Student feedback</h2>
      <p className="mt-1 text-sm text-slate-500">
        Anonymous comments and ratings, available to authorized staff.
      </p>
      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </p>
      ) : entries.length ? (
        <div className="mt-4 divide-y divide-slate-100">
          {entries.map((entry) => (
            <article key={entry.id} className="py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-900">{entry.sessionTitle}</h3>
                <span className="text-sm font-bold text-amber-700">{entry.rating}/5</span>
              </div>
              {entry.focusTags.length > 0 && (
                <p className="mt-2 text-xs text-emerald-800">
                  {entry.focusTags.map((tag) => FEEDBACK_FOCUS_TAG_LABELS[tag]).join(" · ")}
                </p>
              )}
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {entry.comments || "No written comment."}
              </p>
              <time className="mt-2 block text-xs text-slate-400" dateTime={entry.submittedAt}>
                {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(entry.submittedAt))}
              </time>
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-500">No feedback submissions yet.</p>
      )}
    </section>
  );
}
