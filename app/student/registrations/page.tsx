"use client";

import { CalendarDays, MapPin, TicketCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface AttendanceEntry {
  id: string;
  status: "ATTENDED" | "REGISTERED" | "WAITLISTED" | "CANCELLED";
  waitlistPosition: number | null;
  checkedInAt: string | null;
  activitySession: {
    id: string;
    title: string;
    category: string;
    startsAt: string;
    durationMinutes: number;
    location: string;
  };
  checkInPass: {
    pseudonymToken: string;
    pin: string;
    expiresAt: number;
  } | null;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

export default function StudentRegistrationsPage() {
  const [entries, setEntries] = useState<AttendanceEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(Date.now());

  const loadEntries = useCallback(async () => {
    const response = await fetch("/api/registrations", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const result = (await response.json()) as
      | AttendanceEntry[]
      | { error?: string };
    if (!response.ok || !Array.isArray(result)) {
      throw new Error(
        !Array.isArray(result) && result.error
          ? result.error
          : "Unable to load registrations and attendance.",
      );
    }
    setEntries(result);
  }, []);

  useEffect(() => {
    let active = true;
    void loadEntries()
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load registrations and attendance.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const refresh = window.setInterval(() => {
      setNow(Date.now());
      void loadEntries().catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to refresh check-in passes.",
          );
        }
      });
    }, 15_000);
    return () => {
      active = false;
      window.clearInterval(refresh);
    };
  }, [loadEntries]);

  async function cancel(entry: AttendanceEntry) {
    setBusyId(entry.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/registrations/${entry.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Unable to cancel this registration.");
      }
      await loadEntries();
      setNotice("Registration cancelled. The next waitlisted student is promoted automatically.");
    } catch (cancelError) {
      setError(
        cancelError instanceof Error
          ? cancelError.message
          : "Unable to cancel this registration.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <section className="rounded-[2rem] bg-emerald-950 px-6 py-8 text-white sm:px-10">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold tracking-wide text-emerald-100">
          <TicketCheck size={15} /> REGISTRATION & ATTENDANCE
        </p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
          Your attendance log
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-100/80">
          Review every session you booked, check-in records, waitlist positions,
          and rotating passes for upcoming sessions.
        </p>
      </section>

      {error && (
        <p role="alert" className="mt-5 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {notice}
        </p>
      )}

      <section className="mt-7 overflow-hidden rounded-3xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-950">Attendance Log</h2>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading your sessions…</p>
        ) : entries.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            You have not booked a session yet. Explore the Activity Calendar to get started.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {entries.map((entry) => {
              const passSeconds = entry.checkInPass
                ? Math.max(0, Math.ceil((entry.checkInPass.expiresAt - now) / 1000))
                : 0;
              return (
                <article key={entry.id} className="grid gap-4 p-5 md:grid-cols-[1fr_auto]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-slate-950">
                        {entry.activitySession.title}
                      </h3>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                        {entry.status === "WAITLISTED"
                          ? `WAITLISTED #${entry.waitlistPosition ?? "—"}`
                          : entry.status}
                      </span>
                    </div>
                    <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                      <CalendarDays size={15} />
                      {formatDate(entry.activitySession.startsAt)}
                    </p>
                    <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
                      <MapPin size={15} /> {entry.activitySession.location}
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      {entry.checkedInAt
                        ? `Checked in ${formatDate(entry.checkedInAt)}`
                        : "Check-in timestamp: —"}
                    </p>
                  </div>
                  <div className="flex flex-col items-start gap-3 md:items-end">
                    {entry.checkInPass && (
                      <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
                        <p className="flex items-center gap-2 font-semibold">
                          <TicketCheck size={16} /> Check-in pass
                        </p>
                        <p className="mt-1 font-mono">
                          {entry.checkInPass.pseudonymToken} · PIN {entry.checkInPass.pin}
                        </p>
                        <p className="mt-1 text-xs">
                          Rotates in {passSeconds}s
                        </p>
                      </div>
                    )}
                    {(entry.status === "REGISTERED" ||
                      entry.status === "WAITLISTED") && (
                      <button
                        type="button"
                        onClick={() => void cancel(entry)}
                        disabled={busyId === entry.id}
                        className="rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                      >
                        {busyId === entry.id ? "Cancelling…" : "Cancel"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
