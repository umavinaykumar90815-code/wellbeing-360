"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import FeedbackInbox from "@/components/FeedbackInbox";

type UserRole = "STUDENT" | "OPERATOR" | "REVIEWER" | "ADMIN";
type UserFilter = "All" | "Students" | "Operators" | "Reviewers" | "Suspended";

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

interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  pseudonymId: string | null;
  active: boolean;
  createdAt: string;
}

interface UserSummary {
  totalStudents: number;
  totalOperators: number;
  totalReviewers: number;
  totalAdmins: number;
  activeUsers: number;
  suspendedUsers: number;
}

interface AuditLog {
  id: string;
  adminEmail: string;
  action: string;
  targetEmail: string;
  targetRole: UserRole;
  details: string;
  createdAt: string;
}

interface ActivitySession {
  id: string;
  title: string;
  category: string;
  startsAt: string;
  location: string;
  createdAt: string;
}

interface ActivityUser {
  id: string;
  fullName: string;
  email: string;
}

interface UserActivityDetails {
  user: AdminUser & { updatedAt: string };
  activity: {
    registrations: Array<{
      id: string;
      status: string;
      waitlistPosition: number | null;
      registeredAt: string;
      updatedAt: string;
      activitySession: ActivitySession;
    }>;
    checkIns: Array<{
      id: string;
      status: string;
      markedAt: string;
      user: ActivityUser;
      markedBy: ActivityUser | null;
      activitySession: ActivitySession;
    }>;
    checkInsMarked: Array<{
      id: string;
      status: string;
      markedAt: string;
      user: ActivityUser;
      markedBy: ActivityUser | null;
      activitySession: ActivitySession;
    }>;
    trainingCompletions: Array<{
      id: string;
      tier: string;
      completedAt: string;
      durationMinutes: number;
    }>;
    sessionsCreated: Array<ActivitySession>;
    auditLogs: Array<
      AuditLog & { performedByUser: boolean; targetedUser: boolean }
    >;
  };
  summary: {
    registrationCount: number;
    checkInCount: number;
    checkInsMarkedCount: number;
    checkInsPresentCount: number;
    checkInsAbsentCount: number;
    trainingCompletionCount: number;
    sessionsCreatedCount: number;
    auditLogCount: number;
    auditLogsPerformedCount: number;
    auditLogsTargetedCount: number;
  };
}

interface ActivityTimelineEntry {
  id: string;
  occurredAt: string;
  title: string;
  description: string;
}

interface ApiErrorBody {
  message?: string;
  error?: string;
}

const filters: UserFilter[] = [
  "All",
  "Students",
  "Operators",
  "Reviewers",
  "Suspended",
];
const ADMIN_EMAIL = "Use your configured administrator email";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    credentials: "same-origin",
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => null)) as
    | (T & ApiErrorBody)
    | null;

  if (!response.ok) {
    throw new Error(
      payload?.message ?? payload?.error ?? `Request failed (${response.status}).`,
    );
  }

  if (!payload) throw new Error("The server returned an empty response.");
  return payload;
}

function roleLabel(role: UserRole) {
  return role.charAt(0) + role.slice(1).toLowerCase();
}

export default function AdminPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [summary, setSummary] = useState<UserSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [filter, setFilter] = useState<UserFilter>("All");
  const [search, setSearch] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"OPERATOR" | "REVIEWER">("OPERATOR");
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [activityTarget, setActivityTarget] = useState<AdminUser | null>(null);
  const [activityDetails, setActivityDetails] =
    useState<UserActivityDetails | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!activityTarget) return;
    return trapDialogKeyboard(() => setActivityTarget(null));
  }, [activityTarget]);

  const loadData = useCallback(async () => {
    const [directory, logs] = await Promise.all([
      requestJson<{ users: AdminUser[]; summary: UserSummary }>(
        "/api/admin/users",
      ),
      requestJson<AuditLog[]>("/api/admin/audit-logs"),
    ]);
    setUsers(directory.users);
    setSummary(directory.summary);
    setAuditLogs(logs);
  }, []);

  useEffect(() => {
    let active = true;
    void loadData()
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load the admin gateway.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadData]);

  const visibleUsers = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return users.filter((user) => {
      const matchesFilter =
        filter === "All" ||
        (filter === "Suspended" && !user.active) ||
        (filter === "Students" && user.role === "STUDENT") ||
        (filter === "Operators" && user.role === "OPERATOR") ||
        (filter === "Reviewers" && user.role === "REVIEWER");
      const matchesSearch =
        !normalizedSearch ||
        user.fullName.toLowerCase().includes(normalizedSearch) ||
        user.email.toLowerCase().includes(normalizedSearch);
      return matchesFilter && matchesSearch;
    });
  }, [filter, search, users]);

  const activityTimeline = useMemo<ActivityTimelineEntry[]>(() => {
    if (!activityDetails) return [];

    const { activity, user } = activityDetails;
    return [
      ...activity.registrations.map((record) => ({
        id: `registration-${record.id}`,
        occurredAt: record.registeredAt,
        title: `Session registration · ${record.status}`,
        description: `${record.activitySession.title} · ${record.activitySession.category} · ${record.activitySession.location}`,
      })),
      ...activity.checkIns.map((record) => ({
        id: `check-in-${record.id}`,
        occurredAt: record.markedAt,
        title: `Check-in · ${record.status}`,
        description: `${record.activitySession.title} · Marked by ${record.markedBy?.fullName ?? "Unknown"}`,
      })),
      ...activity.checkInsMarked
        .filter((record) => record.user.id !== user.id)
        .map((record) => ({
          id: `check-in-marked-${record.id}`,
          occurredAt: record.markedAt,
          title: `Check-in recorded · ${record.status}`,
          description: `${record.user.fullName} · ${record.activitySession.title}`,
        })),
      ...activity.trainingCompletions.map((record) => ({
        id: `training-${record.id}`,
        occurredAt: record.completedAt,
        title: `Wellness training · ${record.tier}`,
        description: `${record.durationMinutes} minutes completed`,
      })),
      ...activity.sessionsCreated.map((session) => ({
        id: `session-created-${session.id}`,
        occurredAt: session.createdAt,
        title: `Session created · ${session.title}`,
        description: `${session.category} · ${session.location}`,
      })),
      ...activity.auditLogs.map((log) => ({
        id: `audit-${log.id}`,
        occurredAt: log.createdAt,
        title: `Governance · ${log.action.replaceAll("_", " ")}`,
        description: `${log.performedByUser ? "Performed by user" : ""}${log.performedByUser && log.targetedUser ? " and " : ""}${log.targetedUser ? "targeting user" : ""} · ${log.targetEmail} · ${log.details}`,
      })),
    ].sort(
      (left, right) =>
        new Date(right.occurredAt).getTime() -
        new Date(left.occurredAt).getTime(),
    );
  }, [activityDetails]);

  async function openActivity(user: AdminUser) {
    setActivityTarget(user);
    setActivityDetails(null);
    setActivityError("");
    setActivityLoading(true);
    try {
      const details = await requestJson<UserActivityDetails>(
        `/api/admin/users/${encodeURIComponent(user.id)}/activity`,
      );
      setActivityDetails(details);
    } catch (requestError) {
      setActivityError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load this user's activity.",
      );
    } finally {
      setActivityLoading(false);
    }
  }

  async function submitProvision(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ fullName, email, password, role }),
      });
      setFullName("");
      setEmail("");
      setPassword("");
      setNotice(`${roleLabel(role)} account provisioned.`);
      await loadData();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to provision the account.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(user: AdminUser) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/admin/users/${encodeURIComponent(user.id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ active: !user.active }),
      });
      setNotice(`${user.email} ${user.active ? "suspended" : "reactivated"}.`);
      await loadData();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to update account status.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitPasswordReset(
    event: React.FormEvent<HTMLFormElement>,
    user: AdminUser,
  ) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson(
        `/api/admin/users/${encodeURIComponent(user.id)}/reset-password`,
        {
          method: "POST",
          body: JSON.stringify({ newPassword }),
        },
      );
      setResetTarget(null);
      setNewPassword("");
      setNotice(`Password reset for ${user.email}.`);
      await loadData();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to reset the password.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <FeedbackInbox />
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-emerald-800">
            Wellbeing 360 Governance
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">
            Admin Gateway
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Provision staff access, manage accounts, and review governance actions.
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Single-Admin Lock
          </p>
          <p className="mt-1 text-sm font-semibold text-emerald-950">
            {ADMIN_EMAIL}
          </p>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          {notice}
        </div>
      )}

      {loading ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading governance data…
        </p>
      ) : (
        <>
          <section aria-label="Overview" className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {[
              ["Total Students", summary?.totalStudents ?? 0],
              ["Total Operators", summary?.totalOperators ?? 0],
              ["Total Reviewers", summary?.totalReviewers ?? 0],
              ["Active Users", summary?.activeUsers ?? 0],
              ["Suspended Users", summary?.suspendedUsers ?? 0],
            ].map(([label, value]) => (
              <article
                key={label}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <p className="text-sm font-medium text-slate-500">{label}</p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">{value}</p>
              </article>
            ))}
          </section>

          <section className="mb-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="mb-5">
              <h2 className="text-xl font-semibold text-slate-950">
                Provision New Operator or Reviewer
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Staff accounts are created by the administrator only.
              </p>
            </div>
            <form onSubmit={submitProvision} className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <label className="text-sm font-semibold text-slate-700">
                Full Name
                <input
                  required
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  autoComplete="name"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-[#fbfcfa] px-3.5 py-3 font-normal outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Email
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-[#fbfcfa] px-3.5 py-3 font-normal outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Temporary Password
                <input
                  required
                  minLength={8}
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-[#fbfcfa] px-3.5 py-3 font-normal outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Staff Role
                <select
                  value={role}
                  onChange={(event) =>
                    setRole(event.target.value as "OPERATOR" | "REVIEWER")
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-[#fbfcfa] px-3.5 py-3 font-normal outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                >
                  <option value="OPERATOR">Operator</option>
                  <option value="REVIEWER">Reviewer</option>
                </select>
              </label>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
                >
                  {busy ? "Working…" : "Create Staff Account"}
                </button>
              </div>
            </form>
          </section>

          <section className="mb-8 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-5 sm:p-7">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-slate-950">
                    Complete User Directory
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {visibleUsers.length} of {users.length} accounts
                  </p>
                </div>
                <label className="w-full max-w-sm text-sm font-semibold text-slate-700">
                  Search by name or email
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search users…"
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-[#fbfcfa] px-3.5 py-2.5 font-normal outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                  />
                </label>
              </div>
              <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Filter users">
                {filters.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={filter === item}
                    onClick={() => setFilter(item)}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                      filter === item
                        ? "bg-emerald-800 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-[#f8faf5] text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Full Name</th>
                    <th className="px-5 py-3.5">Email</th>
                    <th className="px-5 py-3.5">Role</th>
                    <th className="px-5 py-3.5">Pseudonym ID</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Joined Date</th>
                    <th className="px-5 py-3.5">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleUsers.map((user) => (
                    <tr key={user.id} className="align-top">
                      <td className="px-5 py-4 font-semibold text-slate-900">
                        {user.fullName}
                      </td>
                      <td className="px-5 py-4 text-slate-600">{user.email}</td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                          {roleLabel(user.role)}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-slate-500">
                        {user.pseudonymId ?? "—"}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                            user.active
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-rose-50 text-rose-800"
                          }`}
                        >
                          {user.active ? "Active" : "Suspended"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </td>
                      <td className="min-w-64 px-5 py-4">
                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={activityLoading}
                            onClick={() => void openActivity(user)}
                            className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            View Activity &amp; Info
                          </button>
                        {user.role === "ADMIN" ? (
                          <span className="text-xs font-medium text-slate-400">
                            Protected admin account
                          </span>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void changeStatus(user)}
                                className={`rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50 ${
                                  user.active
                                    ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
                                    : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                }`}
                              >
                                {user.active ? "Suspend" : "Activate"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetTarget(
                                    resetTarget === user.id ? null : user.id,
                                  );
                                  setNewPassword("");
                                  setError("");
                                }}
                                className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
                              >
                                Reset Password
                              </button>
                            </div>
                            {resetTarget === user.id && (
                              <form
                                onSubmit={(event) =>
                                  void submitPasswordReset(event, user)
                                }
                                className="flex flex-col gap-2 sm:flex-row"
                              >
                                <label className="min-w-0 flex-1">
                                  <span className="sr-only">
                                    New password for {user.fullName}
                                  </span>
                                  <input
                                    required
                                    minLength={8}
                                    type="password"
                                    value={newPassword}
                                    onChange={(event) =>
                                      setNewPassword(event.target.value)
                                    }
                                    placeholder="New password"
                                    autoComplete="new-password"
                                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-emerald-700"
                                  />
                                </label>
                                <button
                                  type="submit"
                                  disabled={busy}
                                  className="w-full rounded-lg bg-emerald-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-50 sm:w-auto"
                                >
                                  Save
                                </button>
                              </form>
                            )}
                          </div>
                        )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {visibleUsers.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                        No accounts match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="mb-5">
              <h2 className="text-xl font-semibold text-slate-950">
                Governance Audit Log
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Recent account provisioning, status changes, and password resets.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <article
                  key={log.id}
                  className="grid gap-2 py-4 sm:grid-cols-[180px_1fr_1.2fr]"
                >
                  <time className="text-xs text-slate-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </time>
                  <div>
                    <p className="text-sm font-bold text-emerald-900">
                      {log.action.replaceAll("_", " ")}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {log.targetRole} · {log.targetEmail}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-700">{log.details}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      By {log.adminEmail}
                    </p>
                  </div>
                </article>
              ))}
              {auditLogs.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-500">
                  No governance actions recorded yet.
                </p>
              )}
            </div>
          </section>

          {activityTarget && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  setActivityTarget(null);
                }
              }}
            >
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="user-activity-title"
                className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
              >
                <header className="flex items-start justify-between border-b border-slate-200 p-5 sm:p-7">
                  <div>
                    <h2
                      id="user-activity-title"
                      className="text-xl font-semibold text-slate-950"
                    >
                      View Activity &amp; Info
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {activityDetails?.user.fullName ?? activityTarget.fullName}
                      {" · "}
                      {activityDetails?.user.email ?? activityTarget.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close user activity"
                    onClick={() => setActivityTarget(null)}
                    className="rounded-lg px-3 py-1 text-2xl leading-none text-slate-500 hover:bg-slate-100"
                  >
                    ×
                  </button>
                </header>

                <div className="overflow-y-auto p-5 sm:p-7">
                  {activityLoading && (
                    <p className="py-8 text-center text-sm text-slate-500">
                      Loading account activity…
                    </p>
                  )}
                  {activityError && (
                    <p
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
                    >
                      {activityError}
                    </p>
                  )}
                  {activityDetails && (
                    <>
                      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {[
                          ["ID", activityDetails.user.id],
                          ["Email", activityDetails.user.email],
                          ["Role", roleLabel(activityDetails.user.role)],
                          ["Pseudonym ID", activityDetails.user.pseudonymId ?? "—"],
                          ["Status", activityDetails.user.active ? "Active" : "Suspended"],
                          [
                            "Created",
                            new Date(activityDetails.user.createdAt).toLocaleString(),
                          ],
                          [
                            "Updated",
                            new Date(activityDetails.user.updatedAt).toLocaleString(),
                          ],
                        ].map(([label, value]) => (
                          <div
                            key={label}
                            className="rounded-xl bg-slate-50 p-3"
                          >
                            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                              {label}
                            </dt>
                            <dd className="mt-1 break-all text-sm text-slate-900">
                              {value}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                        {[
                          {
                            label: "Registrations",
                            value: activityDetails.summary.registrationCount,
                          },
                          {
                            label: "Check-ins",
                            value: activityDetails.summary.checkInCount,
                            detail: `${activityDetails.summary.checkInsPresentCount} present · ${activityDetails.summary.checkInsAbsentCount} absent`,
                          },
                          {
                            label: "Check-ins marked",
                            value: activityDetails.summary.checkInsMarkedCount,
                          },
                          {
                            label: "Training logs",
                            value: activityDetails.summary.trainingCompletionCount,
                          },
                          {
                            label: "Sessions created",
                            value: activityDetails.summary.sessionsCreatedCount,
                          },
                          {
                            label: "Audit logs",
                            value: activityDetails.summary.auditLogCount,
                            detail: `${activityDetails.summary.auditLogsPerformedCount} performed · ${activityDetails.summary.auditLogsTargetedCount} targeting`,
                          },
                        ].map(({ label, value, detail }) => (
                          <div
                            key={label}
                            className="rounded-xl border border-slate-200 p-3"
                          >
                            <p className="text-xs text-slate-500">{label}</p>
                            <p className="mt-1 text-xl font-semibold text-slate-950">
                              {value}
                            </p>
                            {detail && (
                              <p className="mt-1 text-xs text-slate-500">
                                {detail}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="mt-7">
                        <h3 className="text-base font-semibold text-slate-950">
                          Chronological Activity
                        </h3>
                        <div className="mt-3 divide-y divide-slate-100">
                          {activityTimeline.map((entry) => (
                            <article
                              key={entry.id}
                              className="grid gap-1 py-4 sm:grid-cols-[180px_1fr]"
                            >
                              <time className="text-xs text-slate-500">
                                {new Date(entry.occurredAt).toLocaleString()}
                              </time>
                              <div>
                                <p className="text-sm font-semibold text-slate-900">
                                  {entry.title}
                                </p>
                                <p className="mt-1 text-sm text-slate-600">
                                  {entry.description}
                                </p>
                              </div>
                            </article>
                          ))}
                          {activityTimeline.length === 0 && (
                            <p className="py-8 text-center text-sm text-slate-500">
                              No activity records found for this account.
                            </p>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </main>
  );
}
