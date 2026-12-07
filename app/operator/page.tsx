"use client";

import {
  Activity,
  CalendarDays,
  Check,
  ClipboardCopy,
  Clock3,
  MapPin,
  Plus,
  Search,
  Save,
  UsersRound,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import type { ActivityCategory } from "@/app/generated/prisma/client";
import { ACTIVITY_CATEGORY_LABELS } from "@/lib/constants";

interface SessionSummary {
  id: string;
  title: string;
  description: string;
  category: ActivityCategory;
  startsAt: string;
  durationMinutes: number;
  capacity: number;
  location: string;
  confirmedCount: number;
  waitlistCount: number;
  spotsRemaining: number;
}

interface AttendanceRosterResponse {
  session: {
    id: string;
    title: string;
    category: ActivityCategory;
    startsAt: string;
    durationMinutes: number;
    capacity: number;
    location: string;
  };
  roster: Array<{
    registrationId: string;
    pseudonymToken: string | null;
    attended: boolean;
  }>;
}

interface RosterEntry {
  registrationId: string;
  pseudonymToken: string | null;
  attended: boolean;
}

interface SessionForm {
  title: string;
  category: ActivityCategory;
  description: string;
  venue: string;
  capacity: number;
  sessionDate: string;
  startTime: string;
  durationMins: number;
}

function todayInKolkata() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function dateTimeLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

const initialForm = (): SessionForm => ({
  title: "",
  category: "YOGA",
  description: "",
  venue: "",
  capacity: 20,
  sessionDate: todayInKolkata(),
  startTime: "07:00",
  durationMins: 45,
});

export default function OperatorPage() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [rosterSearch, setRosterSearch] = useState("");
  const [pin, setPin] = useState("");
  const [form, setForm] = useState<SessionForm>(initialForm);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [copyingHandover, setCopyingHandover] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchSessions = useCallback(async () => {
    const response = await fetch("/api/sessions", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const data = (await response.json()) as
      | SessionSummary[]
      | { error?: string };

    if (!response.ok || !Array.isArray(data)) {
      throw new Error(
        !Array.isArray(data) && data.error
          ? data.error
          : "Unable to load sessions.",
      );
    }

    return data;
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const data = await fetchSessions();
        if (active) {
          setSessions(data);
          setLoadingRoster(data.length > 0);
          setSelectedSessionId((current) =>
            current && data.some((session) => session.id === current)
              ? current
              : (data[0]?.id ?? ""),
          );
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load sessions.",
          );
        }
      } finally {
        if (active) setLoadingSessions(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [fetchSessions]);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!selectedSessionId) {
        return;
      }

      try {
        const response = await fetch(
          `/api/attendance?sessionId=${encodeURIComponent(selectedSessionId)}`,
          { credentials: "same-origin", cache: "no-store" },
        );
        const data = (await response.json()) as
          | AttendanceRosterResponse
          | { error?: string };
        if (!response.ok || !("roster" in data)) {
          throw new Error(
            "error" in data && data.error
              ? data.error
              : "Unable to load attendance roster.",
          );
        }

        if (active) setRoster(data.roster);
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load attendance roster.",
          );
          setRoster([]);
        }
      } finally {
        if (active) setLoadingRoster(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [selectedSessionId]);

  function updateForm<K extends keyof SessionForm>(
    key: K,
    value: SessionForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function publishSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPublishing(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(form),
      });
      const data = (await response.json()) as
        | { id: string; title: string }
        | { error?: string };
      if (!response.ok || !("id" in data)) {
        throw new Error(
          "error" in data && data.error
            ? data.error
            : "Unable to publish session.",
        );
      }

      const updatedSessions = await fetchSessions();
      setSessions(updatedSessions);
      setSelectedSessionId(data.id);
      setLoadingRoster(true);
      setForm(initialForm());
      setNotice(`${data.title} has been published.`);
    } catch (publishError) {
      setError(
        publishError instanceof Error
          ? publishError.message
          : "Unable to publish session.",
      );
    } finally {
      setPublishing(false);
    }
  }

  async function saveAttendance() {
    if (!selectedSessionId || roster.length === 0) return;
    setSavingAttendance(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          sessionId: selectedSessionId,
          records: roster.map(({ registrationId, attended }) => ({
            registrationId,
            attended,
          })),
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        savedCount?: number;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Unable to save attendance.");
      }

      setNotice(`Attendance saved for ${data.savedCount ?? roster.length} students.`);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save attendance.",
      );
    } finally {
      setSavingAttendance(false);
    }
  }

  async function verifyStudentPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (filteredRoster.length !== 1) {
      setError("Filter the roster to exactly one student token before verification.");
      return;
    }

    const candidate = filteredRoster[0];
    if (!selectedSessionId || !candidate.pseudonymToken) {
      setError("A confirmed student token is required for verification.");
      return;
    }

    setVerifyingPin(true);
    try {
      const response = await fetch("/api/attendance/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          sessionId: selectedSessionId,
          pseudonymToken: candidate.pseudonymToken,
          pin,
        }),
      });
      const result = (await response.json()) as {
        error?: string;
        ok?: boolean;
      };

      if (!response.ok || !result.ok) {
        throw new Error(result.error ?? "Unable to verify this student PIN.");
      }

      setRoster((current) =>
        current.map((entry) =>
          entry.registrationId === candidate.registrationId
            ? { ...entry, attended: true }
            : entry,
        ),
      );
      setPin("");
      setNotice(`${candidate.pseudonymToken} verified and checked in.`);
    } catch (verificationError) {
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : "Unable to verify this student PIN.",
      );
    } finally {
      setVerifyingPin(false);
    }
  }

  const selectedSession = sessions.find(
    (session) => session.id === selectedSessionId,
  );
  const presentCount = roster.filter((entry) => entry.attended).length;
  const normalizedSearch = rosterSearch
    .trim()
    .toLowerCase()
    .replace(/^s-?/, "")
    .replace(/-/g, "");
  const filteredRoster = roster.filter((entry) =>
    (entry.pseudonymToken ?? "")
      .toLowerCase()
      .replace(/^s-?/, "")
      .replace(/-/g, "")
      .includes(normalizedSearch),
  );

  async function copyShiftHandover() {
    if (!selectedSession) return;

    setCopyingHandover(true);
    setError("");
    setNotice("");

    const summary = [
      "Wellbeing 360 — Shift Handover",
      `Activity: ${selectedSession.title}`,
      `Venue: ${selectedSession.location}`,
      `Confirmed: ${roster.length}`,
      `Present: ${presentCount}`,
      `No-shows: ${roster.length - presentCount}`,
    ].join("\n");

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser.");
      }
      await navigator.clipboard.writeText(summary);
      setNotice("Anonymized shift handover copied to the clipboard.");
    } catch (copyError) {
      setError(
        copyError instanceof Error
          ? copyError.message
          : "Unable to copy the shift handover.",
      );
    } finally {
      setCopyingHandover(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <section className="rounded-[2rem] bg-emerald-950 px-6 py-8 text-white sm:px-10 sm:py-10">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold tracking-wide text-emerald-100">
          <Activity size={14} /> CAMPUS ACTIVITY OPERATIONS
        </p>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Session operations
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-emerald-100/80">
              Publish inclusive activities and record attendance using
              pseudonymous student tokens only.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-sm text-emerald-50">
            <UsersRound size={17} />
            {sessions.length} scheduled sessions
          </div>
        </div>
      </section>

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

      <div className="mt-7 grid items-start gap-6 xl:grid-cols-[0.88fr_1.12fr]">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-2xl bg-emerald-50 text-emerald-800">
              <Plus size={19} />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Create a session
              </p>
              <h2 className="mt-0.5 text-xl font-semibold text-slate-950">
                Publish new activity
              </h2>
            </div>
          </div>

          <form onSubmit={publishSession} className="mt-6 space-y-4">
            <div>
              <label htmlFor="title" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Activity title
              </label>
              <input
                id="title"
                required
                maxLength={120}
                value={form.title}
                onChange={(event) => updateForm("title", event.target.value)}
                placeholder="e.g. Morning Yoga"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
              />
            </div>

            <div>
              <label htmlFor="category" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Activity type
              </label>
              <select
                id="category"
                value={form.category}
                onChange={(event) =>
                  updateForm("category", event.target.value as ActivityCategory)
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
              >
                {Object.entries(ACTIVITY_CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="description" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Description
              </label>
              <textarea
                id="description"
                required
                rows={3}
                maxLength={2000}
                value={form.description}
                onChange={(event) => updateForm("description", event.target.value)}
                placeholder="Share what students can expect."
                className="w-full resize-y rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
              />
            </div>

            <div>
              <label htmlFor="venue" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Venue
              </label>
              <input
                id="venue"
                required
                value={form.venue}
                onChange={(event) => updateForm("venue", event.target.value)}
                placeholder="Campus Wellness Studio"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sessionDate" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Date
                </label>
                <input
                  id="sessionDate"
                  type="date"
                  required
                  value={form.sessionDate}
                  onChange={(event) => updateForm("sessionDate", event.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="startTime" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Start time
                </label>
                <input
                  id="startTime"
                  type="time"
                  required
                  value={form.startTime}
                  onChange={(event) => updateForm("startTime", event.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="capacity" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Capacity
                </label>
                <input
                  id="capacity"
                  type="number"
                  required
                  min={1}
                  max={200}
                  value={form.capacity}
                  onChange={(event) => updateForm("capacity", Number(event.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="durationMins" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Duration (mins)
                </label>
                <input
                  id="durationMins"
                  type="number"
                  required
                  min={1}
                  max={1440}
                  value={form.durationMins}
                  onChange={(event) => updateForm("durationMins", Number(event.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={publishing}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
            >
              <Plus size={17} />
              {publishing ? "Publishing…" : "Publish activity"}
            </button>
          </form>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Attendance
              </p>
              <h2 className="mt-1 text-xl font-semibold text-slate-950">
                Confirmed student roster
              </h2>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Check size={16} className="text-emerald-700" />
              {presentCount} of {roster.length} marked present
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor="sessionSelect" className="mb-1.5 block text-sm font-semibold text-slate-700">
              Select activity session
            </label>
            <select
              id="sessionSelect"
              value={selectedSessionId}
              disabled={loadingSessions || sessions.length === 0}
              onChange={(event) => {
                setRoster([]);
                setRosterSearch("");
                setPin("");
                setLoadingRoster(true);
                setSelectedSessionId(event.target.value);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-emerald-700 disabled:bg-slate-50"
            >
              {sessions.length === 0 ? (
                <option value="">No sessions published yet</option>
              ) : (
                sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.title} · {dateTimeLabel(session.startsAt)}
                  </option>
                ))
              )}
            </select>
          </div>

          {selectedSession && (
            <>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 rounded-2xl bg-[#f7f8f3] px-4 py-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays size={14} className="text-emerald-800" />
                  {dateTimeLabel(selectedSession.startsAt)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={14} className="text-emerald-800" />
                  {selectedSession.location}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 size={14} className="text-emerald-800" />
                  {selectedSession.durationMinutes} min
                </span>
              </div>
              <button
                type="button"
                onClick={() => void copyShiftHandover()}
                disabled={copyingHandover}
                className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-50"
              >
                <ClipboardCopy size={15} />
                {copyingHandover ? "Copying…" : "Copy Shift Handover"}
              </button>
            </>
          )}

          <div className="mt-5 grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Filter roster by pseudonymous token</span>
              <Search
                size={17}
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={rosterSearch}
                onChange={(event) => setRosterSearch(event.target.value)}
                placeholder="Filter by token, e.g. 4821..."
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
              />
            </label>
            <form onSubmit={verifyStudentPin} className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Verify Student PIN</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{3}"
                  maxLength={3}
                  value={pin}
                  onChange={(event) =>
                    setPin(event.target.value.replace(/\D/g, "").slice(0, 3))
                  }
                  placeholder="Verify Student PIN"
                  aria-label="Verify Student PIN"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm font-mono tracking-widest outline-none transition placeholder:font-sans placeholder:tracking-normal focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                />
              </label>
              <button
                type="submit"
                disabled={
                  filteredRoster.length !== 1 ||
                  pin.length !== 3 ||
                  verifyingPin ||
                  loadingRoster
                }
                className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-3 py-3 text-xs font-bold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {verifyingPin ? "Verifying…" : "Verify PIN"}
              </button>
            </form>
            <button
              type="button"
              onClick={() =>
                setRoster((current) =>
                  current.map((entry) => ({ ...entry, attended: true })),
                )
              }
              disabled={!roster.length || loadingRoster}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-100 px-4 py-3 text-sm font-bold text-emerald-950 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check size={16} />
              Mark All Present
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Quick action updates this roster; select Save Attendance to record it.
          </p>

          <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
            <div className="grid grid-cols-[1fr_auto] items-center bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">
              <span>Pseudonymous student</span>
              <span>Attendance</span>
            </div>
            {loadingRoster ? (
              <div className="space-y-3 p-4">
                {[1, 2, 3].map((row) => (
                  <div key={row} className="h-10 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : roster.length && filteredRoster.length ? (
              <ul className="divide-y divide-slate-100">
                {filteredRoster.map((entry) => (
                  <li
                    key={entry.registrationId}
                    className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3.5"
                  >
                    <span className="font-mono text-sm font-bold tracking-wide text-slate-800">
                      {entry.pseudonymToken ?? "Token unavailable"}
                    </span>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-emerald-800">
                        <input
                          type="checkbox"
                          checked={entry.attended}
                          onChange={() =>
                            setRoster((current) =>
                              current.map((item) =>
                                item.registrationId === entry.registrationId
                                  ? { ...item, attended: true }
                                  : item,
                              ),
                            )
                          }
                          aria-label={`Mark ${entry.pseudonymToken ?? "student"} present`}
                          className="size-4 accent-emerald-800"
                        />
                        Present
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-500">
                        <input
                          type="checkbox"
                          checked={!entry.attended}
                          onChange={() =>
                            setRoster((current) =>
                              current.map((item) =>
                                item.registrationId === entry.registrationId
                                  ? { ...item, attended: false }
                                  : item,
                              ),
                            )
                          }
                          aria-label={`Mark ${entry.pseudonymToken ?? "student"} absent`}
                          className="size-4 accent-slate-500"
                        />
                        Absent
                      </label>
                    </div>
                  </li>
                ))}
              </ul>
            ) : roster.length ? (
              <div className="px-5 py-10 text-center">
                <Search className="mx-auto text-slate-300" size={24} />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  No tokens match this filter.
                </p>
              </div>
            ) : (
              <div className="px-5 py-12 text-center">
                <UsersRound className="mx-auto text-slate-300" size={27} />
                <p className="mt-3 text-sm font-semibold text-slate-700">
                  {selectedSessionId
                    ? "No confirmed registrations for this session."
                    : "Publish or select a session to view its roster."}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Only confirmed students appear in the operator roster.
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void saveAttendance()}
            disabled={!roster.length || savingAttendance || loadingRoster}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-800 bg-white px-4 py-3 text-sm font-bold text-emerald-900 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400"
          >
            <Save size={16} />
            {savingAttendance ? "Saving attendance…" : "Save attendance"}
          </button>
          <p className="mt-3 text-center text-xs leading-5 text-slate-400">
            Student names and email addresses are never shown on this roster.
          </p>
        </section>
      </div>
    </main>
  );
}
