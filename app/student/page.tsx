"use client";

import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  Check,
  Clock3,
  MapPin,
  MessageCircle,
  TicketCheck,
  UsersRound,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ActivityCategory,
  BarrierCode,
  RegistrationStatus,
} from "@/app/generated/prisma/client";
import {
  ACCESS_BARRIER_LABELS,
  ACTIVITY_CATEGORY_LABELS,
} from "@/lib/constants";

interface ActivitySessionView {
  id: string;
  title: string;
  description: string;
  category: ActivityCategory;
  startsAt: string;
  durationMinutes: number;
  capacity: number;
  location: string;
  registeredCount: number;
  confirmedCount: number;
  waitlistCount: number;
  spotsRemaining: number;
  userRegistration: {
    status: RegistrationStatus;
    waitlistPosition: number | null;
  } | null;
  checkInPass?: {
    pseudonymToken: string;
    pin: string;
    expiresAt: number;
  } | null;
}

const categories: ActivityCategory[] = ["YOGA", "MOVE_30", "WALK", "SPORTS"];

function trapDialogKeyboard(onEscape: () => void) {
  const dialog = document.querySelector<HTMLElement>(
    '[role="dialog"][aria-modal="true"]',
  );
  if (!dialog) return;

  const previousFocus = document.activeElement;
  const getFocusable = () =>
    Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => element.getClientRects().length > 0);
  const focusable = getFocusable();
  const initialFocus =
    dialog.querySelector<HTMLElement>('button[aria-label^="Close"]') ??
    focusable[0];
  initialFocus?.focus({ preventScroll: true });

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      onEscape();
      return;
    }
    if (event.key !== "Tab") return;
    const items = getFocusable();
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) {
      event.preventDefault();
    } else if (!dialog.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  window.addEventListener("keydown", handleKeyDown);

  return () => {
    window.removeEventListener("keydown", handleKeyDown);
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
  };
}

function formattedDate(value: string) {
  const date = new Date(value);
  return {
    day: new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata",
    }).format(date),
    time: new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    }).format(date),
  };
}

function escapeIcsText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/([;,])/g, "\\$1");
}

function foldIcsLine(line: string) {
  const encoder = new TextEncoder();
  const folded: string[] = [];
  let current = "";
  let byteLength = 0;

  for (const character of Array.from(line)) {
    const characterBytes = encoder.encode(character).length;
    if (byteLength + characterBytes > 75) {
      folded.push(current);
      current = ` ${character}`;
      byteLength = 1 + characterBytes;
    } else {
      current += character;
      byteLength += characterBytes;
    }
  }

  folded.push(current);
  return folded.join("\r\n");
}

function icsTimestamp(value: Date) {
  return value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function createSessionCalendarFile(session: ActivitySessionView) {
  const start = new Date(session.startsAt);
  if (Number.isNaN(start.getTime())) {
    throw new Error("This session has an invalid start time.");
  }
  const end = new Date(start.getTime() + session.durationMinutes * 60_000);
  const description = escapeIcsText(session.description);
  const summary = escapeIcsText(session.title);
  const location = escapeIcsText(session.location);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Wellbeing 360//Campus Activities//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${session.id}@wellbeing360.local`,
    `DTSTAMP:${icsTimestamp(new Date())}`,
    `DTSTART:${icsTimestamp(start)}`,
    `DTEND:${icsTimestamp(end)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `LOCATION:${location}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${summary}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}

export default function StudentCalendarPage() {
  const [sessions, setSessions] = useState<ActivitySessionView[]>([]);
  const [category, setCategory] = useState<ActivityCategory | "ALL">("ALL");
  const [loading, setLoading] = useState(true);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [feedbackSession, setFeedbackSession] =
    useState<ActivitySessionView | null>(null);
  const [checkInPassSession, setCheckInPassSession] =
    useState<ActivitySessionView | null>(null);
  const [passError, setPassError] = useState("");
  const [passRefreshing, setPassRefreshing] = useState(false);
  const [passClock, setPassClock] = useState(() => Date.now());
  const refreshedPassExpiry = useRef<number | null>(null);
  const passRefreshInProgress = useRef(false);
  const passRetryAfter = useRef(0);
  const [rating, setRating] = useState(5);
  const [barrierCode, setBarrierCode] = useState<BarrierCode | "">("");
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const activeDialog = feedbackSession
    ? "feedback"
    : checkInPassSession
      ? "check-in-pass"
      : null;

  useEffect(() => {
    if (!activeDialog) return;
    return trapDialogKeyboard(() => {
      setFeedbackSession(null);
      setCheckInPassSession(null);
    });
  }, [activeDialog]);

  const fetchSessions = useCallback(async (filter: ActivityCategory | "ALL") => {
    const query =
      filter === "ALL" ? "" : `?category=${encodeURIComponent(filter)}`;
    const response = await fetch(`/api/sessions${query}`, {
      credentials: "same-origin",
      cache: "no-store",
    });
    const data = (await response.json()) as
      | ActivitySessionView[]
      | { error?: string };

    if (!response.ok || !Array.isArray(data)) {
      throw new Error(
        !Array.isArray(data) && data.error
          ? data.error
          : "Unable to load activities.",
      );
    }

    return data;
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const data = await fetchSessions(category);
        if (active) setSessions(data);
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load activities.",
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
  }, [category, fetchSessions]);

  const loadSessions = useCallback(async () => {
    const updatedSessions = await fetchSessions(category);
    setSessions(updatedSessions);
    setCheckInPassSession((current) => {
      if (!current) return null;
      const updated = updatedSessions.find(
        (session) => session.id === current.id,
      );
      return updated?.checkInPass ? updated : null;
    });
    return updatedSessions;
  }, [category, fetchSessions]);

  useEffect(() => {
    const checkInPass = checkInPassSession?.checkInPass;
    if (!checkInPass) return;

    const interval = window.setInterval(() => {
      const now = Date.now();
      setPassClock(now);

      if (
        now < checkInPass.expiresAt ||
        refreshedPassExpiry.current === checkInPass.expiresAt ||
        passRefreshInProgress.current ||
        now < passRetryAfter.current
      ) {
        return;
      }

      refreshedPassExpiry.current = checkInPass.expiresAt;
      passRefreshInProgress.current = true;
      setPassRefreshing(true);

      void loadSessions()
        .then((updatedSessions) => {
          const updatedPass = updatedSessions.find((session) => session.id === checkInPassSession.id)
            ?.checkInPass;
          if (!updatedPass) {
            setCheckInPassSession(null);
            setError("This registration is no longer confirmed.");
            return;
          }
          if (updatedPass.expiresAt <= checkInPass.expiresAt) {
            setPassError("PIN refresh returned an expired window. Retrying shortly.");
            passRetryAfter.current = Date.now() + 5_000;
            refreshedPassExpiry.current = null;
            return;
          }
          setPassError("");
          passRetryAfter.current = 0;
        })
        .catch(() => {
          setPassError("Unable to refresh your PIN. Retrying shortly.");
          passRetryAfter.current = Date.now() + 5_000;
          refreshedPassExpiry.current = null;
        })
        .finally(() => {
          passRefreshInProgress.current = false;
          setPassRefreshing(false);
        });
    }, 500);

    return () => window.clearInterval(interval);
  }, [checkInPassSession, loadSessions]);

  const confirmedUpcoming = useMemo(
    () =>
      sessions.filter(
        (session) =>
          session.userRegistration?.status === "REGISTERED" &&
          new Date(session.startsAt).getTime() > Date.now(),
      ).length,
    [sessions],
  );
  const spotsOpen = useMemo(
    () =>
      sessions.reduce(
        (total, session) => total + session.spotsRemaining,
        0,
      ),
    [sessions],
  );
  const upcomingSessions = sessions.filter(
    (session) => new Date(session.startsAt).getTime() >= Date.now(),
  );
  const pastSessions = sessions.filter(
    (session) => new Date(session.startsAt).getTime() < Date.now(),
  );

  async function changeRegistration(session: ActivitySessionView) {
    const activeRegistration = session.userRegistration;
    const method = activeRegistration ? "DELETE" : "POST";
    setBusySessionId(session.id);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/registrations", {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ sessionId: session.id }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Unable to update your registration.");
      }

      await loadSessions();
      setNotice(
        activeRegistration
          ? "Your registration has been cancelled."
          : session.spotsRemaining > 0
            ? "You’re registered for this activity."
            : "You’ve joined the waitlist.",
      );
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to update your registration.",
      );
    } finally {
      setBusySessionId(null);
    }
  }

  function showCheckInPass(session: ActivitySessionView) {
    setCheckInPassSession(session);
    setPassError("");
    refreshedPassExpiry.current = null;
  }

  function downloadCalendar(session: ActivitySessionView) {
    setError("");
    setNotice("");

    try {
      const content = createSessionCalendarFile(session);
      const file = new Blob([content], { type: "text/calendar;charset=utf-8" });
      const objectUrl = URL.createObjectURL(file);
      const link = document.createElement("a");
      const filename =
        session.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "activity";

      link.href = objectUrl;
      link.download = `wellbeing-360-${filename}.ics`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
      setNotice("Your calendar file has been downloaded.");
    } catch (downloadError) {
      setError(
        downloadError instanceof Error
          ? downloadError.message
          : "Unable to create the calendar file.",
      );
    }
  }

  async function submitFeedback(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!feedbackSession) return;

    setSendingFeedback(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          sessionId: feedbackSession.id,
          rating,
          barrierCode: barrierCode || null,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Unable to send feedback.");
      }

      setFeedbackSession(null);
      setRating(5);
      setBarrierCode("");
      setNotice("Thank you — your anonymous feedback was submitted.");
    } catch (feedbackError) {
      setError(
        feedbackError instanceof Error
          ? feedbackError.message
          : "Unable to send feedback.",
      );
    } finally {
      setSendingFeedback(false);
    }
  }

  const activeCheckInPass = checkInPassSession?.checkInPass;
  const passSecondsRemaining = activeCheckInPass
    ? Math.max(
        0,
        Math.ceil((activeCheckInPass.expiresAt - passClock) / 1000),
      )
    : 0;
  const passProgress = activeCheckInPass
    ? Math.min(
        100,
        Math.max(0, ((activeCheckInPass.expiresAt - passClock) / 60_000) * 100),
      )
    : 0;
  const passExpired =
    !!activeCheckInPass && activeCheckInPass.expiresAt <= passClock;

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <section className="relative overflow-hidden rounded-[2rem] bg-emerald-950 px-6 py-8 text-white sm:px-10 sm:py-11">
        <div
          aria-hidden="true"
          className="absolute -right-14 -top-28 size-80 rounded-full border border-emerald-300/20"
        />
        <div
          aria-hidden="true"
          className="absolute -right-2 -top-12 size-56 rounded-full border border-emerald-300/20"
        />
        <div className="relative max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-100">
            <CalendarDays size={14} />
            CAMPUS ACTIVITY CALENDAR
          </p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">
            Find your next moment to move.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-emerald-100/80 sm:text-base">
            Join a gentle stretch, take a campus walk, or try something new.
            Choose what feels right for you.
          </p>
        </div>
        <div className="relative mt-8 grid max-w-lg grid-cols-2 gap-3">
          <div className="rounded-2xl border border-white/10 bg-white/10 p-4">
            <p className="text-xs font-medium text-emerald-100/75">
              Your registered activities
            </p>
            <p className="mt-1 text-2xl font-semibold">{confirmedUpcoming}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/10 p-4">
            <p className="text-xs font-medium text-emerald-100/75">
              Open places across this view
            </p>
            <p className="mt-1 text-2xl font-semibold">{spotsOpen}</p>
          </div>
        </div>
      </section>

      <section className="mt-9">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-emerald-800">Explore</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
                Upcoming activities
            </h2>
          </div>
          <p className="text-sm text-slate-500">
            Times shown in India Standard Time
          </p>
        </div>

        <div className="mt-5 flex flex-wrap gap-2" aria-label="Filter by activity type">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setError("");
              setCategory("ALL");
            }}
            aria-pressed={category === "ALL"}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              category === "ALL"
                ? "bg-emerald-800 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:border-emerald-300"
            }`}
          >
            All activities
          </button>
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setLoading(true);
                setError("");
                setCategory(item);
              }}
              aria-pressed={category === item}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                category === item
                  ? "bg-emerald-800 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-emerald-300"
              }`}
            >
              {ACTIVITY_CATEGORY_LABELS[item]}
            </button>
          ))}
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
          <div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-72 animate-pulse rounded-3xl bg-white shadow-sm" />
            ))}
          </div>
        ) : upcomingSessions.length === 0 ? (
          <div className="mt-7 rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <CalendarDays className="mx-auto text-slate-400" size={28} />
            <h3 className="mt-3 font-semibold text-slate-800">No activities found</h3>
            <p className="mt-1 text-sm text-slate-500">
              Try a different activity type or check back soon.
            </p>
          </div>
        ) : (
          <div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {upcomingSessions.map((session) => {
              const when = formattedDate(session.startsAt);
              const registration = session.userRegistration;
              const isWaitlisted =
                registration?.status === "WAITLISTED";
              const isConfirmed =
                registration?.status === "REGISTERED";
              const full = session.spotsRemaining === 0;

              return (
                <article
                  key={session.id}
                  className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_8px_30px_-24px_rgba(20,54,39,0.28)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_38px_-24px_rgba(20,54,39,0.3)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900">
                      <Activity size={13} />
                      {ACTIVITY_CATEGORY_LABELS[session.category]}
                    </span>
                    {isConfirmed ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-900">
                        <Check size={12} /> Registered
                      </span>
                    ) : isWaitlisted ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                        Waitlisted #{registration.waitlistPosition}
                      </span>
                    ) : null}
                  </div>

                  <h3 className="mt-4 text-xl font-semibold tracking-tight text-slate-950">
                    {session.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 min-h-12 text-sm leading-6 text-slate-500">
                    {session.description}
                  </p>

                  <div className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
                    <div className="flex items-center gap-2.5 text-slate-600">
                      <CalendarDays size={16} className="shrink-0 text-emerald-800" />
                      <span>{when.day} <span className="text-slate-300">·</span> {when.time}</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-slate-600">
                      <Clock3 size={16} className="shrink-0 text-emerald-800" />
                      <span>{session.durationMinutes} minutes</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-slate-600">
                      <MapPin size={16} className="shrink-0 text-emerald-800" />
                      <span className="truncate">{session.location}</span>
                    </div>
                  </div>

                  <div className="mt-5 rounded-2xl bg-[#f7f8f3] px-4 py-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700">
                        {session.registeredCount} / {session.capacity} spots filled
                      </span>
                      <span className={full ? "font-semibold text-amber-800" : "font-semibold text-emerald-800"}>
                        {full ? "Full" : `${session.spotsRemaining} open`}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-emerald-700"
                        style={{
                          width: `${Math.min(
                            100,
                            (session.registeredCount / session.capacity) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                      <UsersRound size={13} />
                      {session.waitlistCount} on the waitlist
                    </p>
                  </div>

                  <div className="mt-auto space-y-2 pt-5">
                    <div className={`grid ${isConfirmed ? "grid-cols-2" : "grid-cols-1"} gap-2`}>
                      {isConfirmed && (
                        <button
                          type="button"
                          onClick={() => showCheckInPass(session)}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-800 px-3 py-2.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-50 sm:text-sm"
                        >
                          <TicketCheck size={16} />
                          Show Check-In Pass
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadCalendar(session)}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 sm:text-sm"
                      >
                        <CalendarPlus size={16} />
                        Add to Calendar (.ics)
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void changeRegistration(session)}
                        disabled={busySessionId === session.id}
                        className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition disabled:cursor-wait disabled:opacity-60 ${
                          registration
                            ? "border border-slate-200 bg-white text-slate-700 hover:bg-rose-50 hover:text-rose-700"
                            : "bg-emerald-800 text-white hover:bg-emerald-900"
                        }`}
                      >
                        {registration
                          ? isWaitlisted
                            ? "Leave Waitlist"
                            : "Cancel Registration"
                          : full
                            ? "Join Waitlist"
                            : "Join Activity"}
                        {!registration && <ArrowUpRight size={16} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFeedbackSession(session);
                          setError("");
                        }}
                        aria-label={`Give feedback for ${session.title}`}
                        className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900"
                      >
                        <MessageCircle size={17} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold text-slate-950">Past sessions</h2>
        {pastSessions.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
            Past sessions will appear here after they take place.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 rounded-3xl border border-slate-200 bg-white">
            {pastSessions.map((session) => (
              <article key={session.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <h3 className="font-semibold text-slate-950">{session.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    {formattedDate(session.startsAt).day} · {formattedDate(session.startsAt).time} · {session.location}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {session.registeredCount}/{session.capacity} registered · {session.waitlistCount} waitlisted
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadCalendar(session)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-emerald-50"
                >
                  <CalendarPlus size={16} /> Export (.ics)
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {feedbackSession && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setFeedbackSession(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-title"
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  Anonymous feedback
                </p>
                <h2 id="feedback-title" className="mt-2 text-2xl font-semibold text-slate-950">
                  How was it?
                </h2>
                <p className="mt-1 text-sm text-slate-500">{feedbackSession.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackSession(null)}
                aria-label="Close feedback"
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <form onSubmit={submitFeedback} className="mt-6 space-y-6">
              <fieldset>
                <legend className="text-sm font-semibold text-slate-700">
                  Your rating
                </legend>
                <div className="mt-3 flex gap-2" aria-label={`${rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRating(value)}
                      aria-label={`${value} star${value === 1 ? "" : "s"}`}
                      aria-pressed={rating === value}
                      className="rounded-lg p-1 transition hover:scale-110 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    >
                      <span className={value <= rating ? "text-amber-500" : "text-slate-200"}>
                        ★
                      </span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <div>
                <label htmlFor="barrier" className="text-sm font-semibold text-slate-700">
                  Was anything a barrier? <span className="font-normal text-slate-400">Optional</span>
                </label>
                <select
                  id="barrier"
                  value={barrierCode}
                  onChange={(event) => setBarrierCode(event.target.value as BarrierCode | "")}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                >
                  <option value="">No barrier to share</option>
                  {Object.entries(ACCESS_BARRIER_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
              </div>

              {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
              <button
                type="submit"
                disabled={sendingFeedback}
                className="w-full rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
              >
                {sendingFeedback ? "Submitting…" : "Submit anonymous feedback"}
              </button>
              <p className="text-center text-xs text-slate-400">
                Your rating and barrier choice are not linked to your account.
              </p>
            </form>
          </section>
        </div>
      )}

      {checkInPassSession && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setCheckInPassSession(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="check-in-pass-title"
            className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-white/15 bg-emerald-950 text-white shadow-2xl"
          >
            <div aria-hidden="true" className="absolute -right-20 -top-20 size-64 rounded-full border border-emerald-300/15" />
            <div className="relative p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-2 rounded-full bg-emerald-300/15 px-3 py-1.5 text-xs font-bold tracking-wide text-emerald-100">
                    <TicketCheck size={14} />
                    SESSION CHECK-IN
                  </p>
                  <h2 id="check-in-pass-title" className="mt-4 text-2xl font-semibold">
                    Your live pass
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckInPassSession(null)}
                  aria-label="Close check-in pass"
                  className="rounded-full p-2 text-emerald-100 transition hover:bg-white/10 hover:text-white"
                >
                  <X size={19} />
                </button>
              </div>

              <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.06] p-5 text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200/75">
                  Show token and PIN to the operator
                </p>
                <p className="mt-3 min-h-14 font-mono text-4xl font-black tracking-[0.12em] text-white sm:text-5xl">
                  {checkInPassSession.checkInPass?.pseudonymToken ?? "Unavailable"}
                </p>
                <p className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200/75">
                  Rotating verification PIN
                </p>
                <p className="mt-1 font-mono text-5xl font-black tracking-[0.2em] text-white">
                  {passRefreshing || passExpired
                    ? "•••"
                    : activeCheckInPass?.pin ?? "Unavailable"}
                </p>
                {activeCheckInPass && (
                  <>
                    <div
                      className="mt-4 h-2 overflow-hidden rounded-full bg-white/15"
                      role="progressbar"
                      aria-label="PIN time remaining"
                      aria-valuemin={0}
                      aria-valuemax={60}
                      aria-valuenow={passSecondsRemaining}
                    >
                      <div
                        className="h-full rounded-full bg-emerald-300 transition-[width] duration-500"
                        style={{ width: `${passProgress}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs font-medium text-emerald-100/80">
                      {passRefreshing
                        ? "Refreshing PIN…"
                        : passExpired
                          ? "PIN expired · refreshing now"
                          : `New PIN in ${passSecondsRemaining}s`}
                    </p>
                  </>
                )}
                {passError && (
                  <p role="alert" className="mt-3 text-sm text-rose-200">
                    {passError}
                  </p>
                )}
              </div>

              <div className="mt-5">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-200/70">
                  Activity
                </p>
                <h3 className="mt-1 text-lg font-semibold">
                  {checkInPassSession.title}
                </h3>
                <p className="mt-1 flex items-center gap-2 text-sm text-emerald-100/80">
                  <MapPin size={15} />
                  {checkInPassSession.location}
                </p>
              </div>

              <div className="mt-6 flex items-end justify-between border-t border-white/15 pt-5">
                <div>
                  <p className="text-xs font-semibold text-emerald-200/70">
                    LIVE CAMPUS TIME · IST
                  </p>
                  <time
                    aria-label="Live India Standard Time"
                    className="mt-1 block font-mono text-2xl font-bold tabular-nums"
                  >
                    {new Intl.DateTimeFormat("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hour12: true,
                      timeZone: "Asia/Kolkata",
                    }).format(passClock)}
                  </time>
                </div>
                <Clock3 size={22} className="mb-1 text-emerald-300" />
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
